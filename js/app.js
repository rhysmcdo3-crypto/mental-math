/* Mental Math app: screens, sessions, adaptivity, progress and storage. */
(function () {
  'use strict';
  const MM = window.MM, TIPS = window.TIPS;
  const app = document.getElementById('app');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LN = MM.LEVEL_NAMES;
  const BAND = { bullseye: 'B', close: 'C', off: 'O' };
  const BAND_NAME = { B: 'Bullseye', C: 'Close', O: 'Off' };
  const PRACTICE_LEN = 20, SPRINT_MS = 60000, TIP_EVERY = 8;

  // ---------------------------------------------------------------- Storage
  const KEY = 'mentalMath.v1';
  function defaults() {
    const types = {};
    MM.TYPES.forEach((t) => (types[t.id] = !t.optional));
    return { v: 1, settings: { level: 'medium', tol: 'standard', adaptive: true, types },
      adapt: { easy: {}, medium: {}, hard: {} }, sessions: [], bests: { sprint: {}, practice: {} }, lastTip: null };
  }
  function normalize(d) {
    const def = defaults();
    if (!d || d.v !== 1) return def;
    d.settings = Object.assign(def.settings, d.settings || {});
    d.settings.types = Object.assign(defaults().settings.types, d.settings.types || {});
    d.adapt = Object.assign(def.adapt, d.adapt || {});
    d.bests = Object.assign(def.bests, d.bests || {});
    d.sessions = Array.isArray(d.sessions) ? d.sessions : [];
    return d;
  }
  function load() {
    try { return normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return defaults(); }
  }
  let data = load();
  function save() {
    for (let attempt = 0; attempt < 4; attempt++) {
      try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) {
        // Storage full: drop question text from the oldest half of sessions (scores and answers are kept).
        const half = Math.ceil(data.sessions.length / 2);
        data.sessions.slice(0, half).forEach((s) => s.pr.forEach((p) => delete p.q));
      }
    }
    toast('Storage is full. Export a backup from Settings.');
    return false;
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------------------------------------------------------------- Stats
  function answersAt(level) { // chronological answers at a level
    const out = [];
    for (const s of data.sessions) if (s.lvl === level) for (const p of s.pr) out.push(Object.assign({ ts: s.ts }, p));
    return out;
  }
  function byType(answers) {
    const m = {};
    for (const a of answers) (m[a.t] = m[a.t] || []).push(a);
    return m;
  }
  const pts = (b) => (b === 'B' ? 2 : b === 'C' ? 1 : 0);
  function mastery(arr) {
    if (!arr || !arr.length) return null;
    const last = arr.slice(-30);
    return Math.round((last.reduce((s, a) => s + pts(a.b), 0) / (2 * last.length)) * 100);
  }
  const accuracy = (arr) => (arr.length ? arr.filter((a) => a.b !== 'O').length / arr.length : null);
  function bias(arr) {
    const v = arr.filter((a) => a.y !== null && a.e !== undefined && a.e !== null).map((a) => Math.max(-0.5, Math.min(0.5, a.e)));
    return v.length ? (v.reduce((s, x) => s + x, 0) / v.length) * 100 : null;
  }
  const avgSec = (arr) => (arr.length ? arr.reduce((s, a) => s + a.ms, 0) / arr.length / 1000 : null);
  function weakest(level, n, onlyEnabled) {
    const bt = byType(answersAt(level));
    const ids = MM.TYPES.filter((t) => !onlyEnabled || data.settings.types[t.id]).map((t) => t.id);
    const scored = ids.map((id) => ({ id, m: bt[id] && bt[id].length >= 3 ? mastery(bt[id]) : null }));
    const known = scored.filter((x) => x.m !== null).sort((a, b) => a.m - b.m);
    const unknown = scored.filter((x) => x.m === null);
    return known.concat(unknown).slice(0, n).map((x) => x.id);
  }
  const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  function streak() {
    const days = new Set(data.sessions.map((s) => dayKey(s.ts)));
    let d = new Date(), n = 0;
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
    while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function weekly() {
    const now = Date.now(), W = 7 * 864e5;
    const all = [];
    for (const s of data.sessions) for (const p of s.pr) all.push(Object.assign({ ts: s.ts, lvl: s.lvl }, p));
    const tw = all.filter((a) => a.ts > now - W), lw = all.filter((a) => a.ts <= now - W && a.ts > now - 2 * W);
    let improved = null, best = 0;
    const bt = byType(tw), bl = byType(lw);
    for (const id in bt) {
      if (bl[id] && bt[id].length >= 3 && bl[id].length >= 3) {
        const d = accuracy(bt[id]) - accuracy(bl[id]);
        if (d > best) { best = d; improved = id; }
      }
    }
    const bta = byType(answersAt(data.settings.level));
    const weak = Object.keys(bta).filter((id) => bta[id].length >= 5).sort((a, b) => mastery(bta[a]) - mastery(bta[b]))[0];
    return { n: tw.length, acc: accuracy(tw), lastAcc: accuracy(lw), improved, improvedBy: best, weak };
  }

  // ---------------------------------------------------------------- UI helpers
  function show(html) { app.innerHTML = html; window.scrollTo(0, 0); }
  let toastTimer;
  function toast(msg) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
  }
  function seg(k, opts, cur) {
    return `<div class="seg">${opts.map(([v, l]) => `<button data-act="set" data-k="${k}" data-v="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  }
  const levelSeg = (k, cur) => seg(k, MM.LEVELS.map((l) => [l, LN[l]]), cur);
  const tname = (id) => MM.TYPE[id].name;
  const pct = (x, d) => (x === null || x === undefined ? '—' : (x * 100).toFixed(d || 0) + '%');
  function tipCard(tip) {
    return `<div class="tip"><div class="tip-k">Shortcut</div><h3>${esc(tip.title)}</h3><p>${esc(tip.how)}</p><p class="ex">${esc(tip.ex)}</p></div>`;
  }
  function pickTip() {
    const weak = weakest(data.settings.level, 3, true);
    let pool = TIPS.filter((t) => t.helps.some((h) => weak.includes(h)) && t.id !== data.lastTip);
    if (!pool.length || Math.random() < 0.25) pool = TIPS.filter((t) => t.id !== data.lastTip);
    const tip = pool[Math.floor(Math.random() * pool.length)];
    data.lastTip = tip.id; save();
    return tip;
  }
  function chart(vals, fmt, label) {
    if (vals.length < 2) return `<div class="chart empty"><div class="ch-l">${label}</div>Not enough sessions yet</div>`;
    const v = vals.slice(-60), W = 320, H = 110, pad = 8;
    let lo = Math.min(...v), hi = Math.max(...v);
    if (hi === lo) { hi += 1; lo -= 1; }
    const x = (i) => pad + (i * (W - 2 * pad)) / (v.length - 1);
    const y = (val) => H - pad - ((val - lo) * (H - 2 * pad)) / (hi - lo);
    const zero = lo < 0 && hi > 0 ? `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="zero"/>` : '';
    const pts = v.map((val, i) => `${x(i).toFixed(1)},${y(val).toFixed(1)}`).join(' ');
    return `<div class="chart"><div class="ch-l">${label}<span>latest ${fmt(v[v.length - 1])} · high ${fmt(hi)} · low ${fmt(lo)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${zero}<polyline points="${pts}"/>${v.map((val, i) => `<circle cx="${x(i)}" cy="${y(val)}" r="2.5"/>`).join('')}</svg></div>`;
  }

  // ---------------------------------------------------------------- Navigation
  let screen = 'home';
  function go(name, arg) {
    if (run && name !== 'play') endTimers();
    screen = name;
    if (name !== 'home') history.pushState({ s: name }, '');
    ({ home: renderHome, settings: renderSettings, progress: renderProgress, shortcuts: renderShortcuts, results: renderResults }[name])(arg);
  }
  window.addEventListener('popstate', () => {
    if (screen === 'play' && run) { finish(true); return; }
    screen = 'home'; renderHome();
  });

  // ---------------------------------------------------------------- Home
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (screen === 'home') renderHome(); });
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  function renderHome() {
    const S = data.settings, w = weekly(), st = streak();
    const enabled = MM.TYPES.filter((t) => S.types[t.id]).length;
    const bs = data.bests.sprint[S.level], bp = data.bests.practice[S.level];
    let week = '<p class="muted">Answer a few problems and your weekly summary shows up here.</p>';
    if (w.n) {
      const cmp = w.lastAcc !== null ? ` (last week ${pct(w.lastAcc)})` : '';
      week = `<div class="stats"><div><b>${w.n}</b><span>problems</span></div><div><b>${pct(w.acc)}</b><span>accuracy${cmp}</span></div></div>
        ${w.improved ? `<p>Most improved: <b>${esc(tname(w.improved))}</b> (+${Math.round(w.improvedBy * 100)} pts)</p>` : ''}
        ${w.weak ? `<p>Weakest at ${LN[S.level]}: <b>${esc(tname(w.weak))}</b></p>` : ''}`;
    }
    show(`<div class="screen home">
      <header class="hdr"><h1>Mental Math</h1><div class="streak" title="Days in a row">🔥 ${st} day${st === 1 ? '' : 's'}</div></header>
      <section class="card"><h2>This week</h2>${week}</section>
      <div class="label">Level</div>${levelSeg('level', S.level)}
      ${enabled ? '' : '<p class="warn">All problem types are off. Turn some on in Settings.</p>'}
      <button class="big primary" data-act="start" data-mode="practice" ${enabled ? '' : 'disabled'}>Practice<small>${PRACTICE_LEN} problems, your pace</small></button>
      <button class="big sprint" data-act="start" data-mode="sprint" ${enabled ? '' : 'disabled'}>60-second sprint<small>${bs ? 'Best at ' + LN[S.level] + ': ' + bs.pts + ' points' : 'Score as many points as you can'}</small></button>
      <button class="big" data-act="start" data-mode="practice" data-weak="1">Practice my weak spots<small>${weakest(S.level, 3, true).map(tname).map(esc).join(', ')}</small></button>
      <nav class="row3"><button data-act="go" data-to="progress">Progress</button><button data-act="go" data-to="shortcuts">Shortcuts</button><button data-act="go" data-to="settings">Settings</button></nav>
      ${bp ? `<p class="muted center">Best practice at ${LN[S.level]}: ${pct(bp.acc)} accuracy, ${bp.sec.toFixed(1)}s average</p>` : ''}
      ${!standalone() ? (installEvt ? '<button class="install" data-act="install">Install on this phone</button>'
        : '<p class="muted center small">To install: open your browser menu (⋮) and tap <b>Add to Home screen</b> or <b>Install app</b>.</p>') : ''}
    </div>`);
  }

  // ---------------------------------------------------------------- Sessions
  let run = null, tick = null;
  function endTimers() { clearInterval(tick); tick = null; }

  function startSession(mode, weakOnly) {
    const S = data.settings;
    let types = MM.TYPES.filter((t) => S.types[t.id]).map((t) => t.id);
    if (weakOnly) types = weakest(S.level, 3, true);
    if (!types.length) return toast('Turn on at least one problem type in Settings.');
    const bt = byType(answersAt(S.level));
    const weights = {};
    for (const id of types) { const r = (bt[id] || []).slice(-20); weights[id] = r.length >= 5 && accuracy(r) < 0.8 ? 2 : 1; }
    run = { mode, weak: !!weakOnly, level: S.level, tol: S.tol, adaptive: S.adaptive, types, weights,
      ts: Date.now(), pr: [], requeue: [], recent: [], cur: null, shownAt: 0, entry: '', state: 'q', allTop: true, steps: {} };
    screen = 'play';
    history.pushState({ s: 'play' }, '');
    renderPlay();
    if (mode === 'sprint') {
      run.endAt = Date.now() + SPRINT_MS;
      tick = setInterval(updateStatus, 200);
    }
    nextProblem();
  }

  function pickType() {
    const tot = run.types.reduce((s, id) => s + run.weights[id], 0);
    let x = Math.random() * tot;
    for (const id of run.types) { x -= run.weights[id]; if (x < 0) return id; }
    return run.types[run.types.length - 1];
  }
  function stepFor(id) {
    if (!run.adaptive) return 5;
    const A = data.adapt[run.level][id];
    return A ? A.st : 2;
  }
  function nextProblem() {
    let p = null;
    const n = run.pr.length;
    const due = run.requeue.findIndex((q) => q.due <= n);
    if (due >= 0) { p = Object.assign({}, run.requeue[due].p, { again: true }); run.requeue.splice(due, 1); }
    else {
      for (let i = 0; i < 30; i++) {
        const id = pickType();
        p = MM.generate(id, run.level, stepFor(id));
        if (!run.recent.includes(p.text)) break;
      }
    }
    run.recent.push(p.text); if (run.recent.length > 10) run.recent.shift();
    run.cur = p; run.entry = ''; run.state = 'q'; run.shownAt = performance.now();
    document.getElementById('qtype').textContent = tname(p.type) + (p.again ? ' · try again' : '') + (run.adaptive ? ` · step ${p.step}/5` : '');
    document.getElementById('q').textContent = p.text;
    document.getElementById('unit').textContent = 'Answer ' + MM.unitLabel(p.unit);
    const fb = document.getElementById('fb'); fb.hidden = true; fb.className = 'fb';
    updateEntry(); updateStatus();
  }
  function updateEntry() {
    const e = document.getElementById('entry');
    if (e) { e.textContent = run.entry ? run.entry.replace('-', '−') : ' '; e.classList.toggle('placeholder', !run.entry); }
  }
  function updateStatus() {
    const el = document.getElementById('status');
    if (!el || !run) return;
    if (run.mode === 'sprint') {
      const left = Math.max(0, run.endAt - Date.now());
      el.textContent = '0:' + String(Math.ceil(left / 1000)).padStart(2, '0');
      el.classList.toggle('low', left < 10000);
      document.getElementById('pts').textContent = run.pr.reduce((s, p) => s + pts(p.b), 0) + ' pts';
      if (left <= 0) finish(false);
    } else {
      el.textContent = Math.min(run.pr.length + 1, PRACTICE_LEN) + ' / ' + PRACTICE_LEN;
      const done = run.pr.length;
      document.getElementById('pts').textContent = done ? pct(accuracy(run.pr)) : '';
    }
  }

  function renderPlay() {
    const keys = ['7', '8', '9', 'back', '4', '5', '6', '-', '1', '2', '3', '.', 'skip', '0', 'enter'];
    const lab = { back: '⌫', '-': '−', skip: 'Skip', enter: 'Enter' };
    show(`<div class="screen play">
      <div class="topbar"><button data-act="stop" class="ghost">Stop</button><div id="status"></div><div id="pts"></div></div>
      <div class="qwrap"><div class="qtype" id="qtype"></div><div class="q" id="q"></div><div class="unit" id="unit"></div></div>
      <div class="entry" id="entry"></div>
      <div class="fb" id="fb" hidden></div>
      <div class="pad">${keys.map((k) => `<button data-act="key" data-k="${k}" class="k-${k === '-' ? 'minus' : k === '.' ? 'dot' : k}">${lab[k] || k}</button>`).join('')}</div>
    </div>`);
  }

  function press(k) {
    if (!run || screen !== 'play') return;
    if (run.state === 'fb') { if (k === 'enter' || k === 'tap') afterFeedback(); return; }
    if (run.state === 'tip') { if (k === 'enter' || k === 'tap') { run.state = 'q'; nextProblem(); } return; }
    if (k === 'back') run.entry = run.entry.slice(0, -1);
    else if (k === '-') run.entry = run.entry.startsWith('-') ? run.entry.slice(1) : '-' + run.entry;
    else if (k === '.') { if (!run.entry.includes('.')) run.entry += (/\d$/.test(run.entry) ? '' : '0') + '.'; }
    else if (/^\d$/.test(k)) { if (run.entry.replace(/[-.]/g, '').length < 12) run.entry += k; }
    else if (k === 'skip') return submit(null);
    else if (k === 'enter') {
      const v = parseFloat(run.entry);
      if (!run.entry || Number.isNaN(v)) return;
      return submit(v);
    }
    updateEntry();
  }

  function submit(v) {
    const p = run.cur;
    const ms = Math.round(performance.now() - run.shownAt);
    const sc = MM.score(v, p, run.tol);
    const b = BAND[sc.band];
    run.pr.push({ t: p.type, q: p.text, u: p.unit, a: Number(p.answer.toPrecision(8)), y: v, b, ms, s: p.step,
      e: sc.signed === null ? null : Number(sc.signed.toFixed(4)), r: p.again ? 1 : 0 });
    if (p.step < 5) run.allTop = false;
    if (sc.band === 'off' && !p.again) run.requeue.push({ p, due: run.pr.length + 3 });
    let note = '';
    if (run.adaptive) {
      const ch = adaptUpdate(run.level, p.type, sc.band, ms);
      if (ch) note = `${tname(p.type)} steps ${ch > 0 ? 'up' : 'down'} to ${data.adapt[run.level][p.type].st}/5`;
    }
    if (run.mode === 'sprint') {
      flash(sc.band);
      updateStatus();
      if (run) nextProblem();
      return;
    }
    // Practice: show the gap, wait for a tap
    const fb = document.getElementById('fb');
    let gap = '';
    if (v !== null) {
      const e = Math.abs(sc.signed) * 100;
      gap = e < 0.05 ? ' · spot on' : ` · ${e < 10 ? e.toFixed(1) : Math.round(e)}% ${sc.signed > 0 ? 'high' : 'low'}`;
    }
    fb.className = 'fb ' + sc.band;
    fb.innerHTML = `<div class="fb-b">${BAND_NAME[b]}${v === null ? ' (skipped)' : ''}</div>
      <div>You: ${v === null ? '—' : MM.fmtAns(v)} · Actual: <b>${MM.fmtAns(p.answer)}</b>${gap}</div>
      ${note ? `<div class="fb-n">${esc(note)}</div>` : ''}<div class="fb-c">Tap to continue</div>`;
    fb.hidden = false;
    run.state = 'fb';
    updateStatus();
  }
  function afterFeedback() {
    const n = run.pr.length;
    if (n >= PRACTICE_LEN) return finish(false);
    if (n % TIP_EVERY === 0) {
      run.state = 'tip';
      const fb = document.getElementById('fb');
      fb.className = 'fb tipfb';
      fb.innerHTML = tipCard(pickTip()) + '<div class="fb-c">Tap to continue</div>';
      return;
    }
    nextProblem();
  }
  function flash(band) {
    document.body.classList.remove('fl-bullseye', 'fl-close', 'fl-off');
    void document.body.offsetWidth;
    document.body.classList.add('fl-' + band);
    setTimeout(() => document.body.classList.remove('fl-' + band), 350);
  }
  function adaptUpdate(level, id, band, ms) {
    const A = data.adapt[level][id] || (data.adapt[level][id] = { st: 2, streak: 0, rec: [] });
    if (band === 'bullseye' && ms < MM.targetMs(level, id)) A.streak++; else A.streak = 0;
    A.rec.push(band); if (A.rec.length > 3) A.rec.shift();
    let ch = 0;
    if (A.streak >= 5) { if (A.st < 5) { A.st++; ch = 1; } A.streak = 0; A.rec = []; }
    else if (A.rec.filter((x) => x === 'off').length >= 2) { if (A.st > 1) { A.st--; ch = -1; } A.rec = []; A.streak = 0; }
    return ch;
  }

  function finish(viaBack) {
    endTimers();
    const r = run; run = null;
    if (!r.pr.length) { save(); screen = 'home'; renderHome(); return; }
    const total = r.pr.reduce((s, p) => s + pts(p.b), 0);
    const sess = { ts: r.ts, end: Date.now(), mode: r.mode, lvl: r.level, tol: r.tol, types: r.types, weak: r.weak, pts: total, pr: r.pr };
    data.sessions.push(sess);
    let newBest = false;
    if (r.mode === 'sprint') {
      const b = data.bests.sprint[r.level];
      if (!b || total > b.pts) { newBest = !!b || total > 0; data.bests.sprint[r.level] = { pts: total, ts: r.ts }; }
    } else if (r.pr.length >= 10 && !r.weak) {
      const acc = accuracy(r.pr), sec = avgSec(r.pr), b = data.bests.practice[r.level];
      if (!b || acc > b.acc || (acc === b.acc && sec < b.sec)) { newBest = !!b; data.bests.practice[r.level] = { acc, sec, ts: r.ts }; }
    }
    save();
    const suggest = r.adaptive && r.allTop && r.pr.length >= 10 && r.level !== 'hard' ? MM.LEVELS[MM.LEVELS.indexOf(r.level) + 1] : null;
    screen = 'results';
    if (!viaBack) history.replaceState({ s: 'results' }, '');
    renderResults({ sess, newBest, suggest });
  }

  // ---------------------------------------------------------------- Results
  function renderResults(x) {
    const s = x.sess, pr = s.pr;
    const c = { B: 0, C: 0, O: 0 };
    pr.forEach((p) => c[p.b]++);
    const head = s.mode === 'sprint'
      ? `<div class="score">${s.pts}<span>points</span></div>`
      : `<div class="score">${pct(accuracy(pr))}<span>accuracy · ${avgSec(pr).toFixed(1)}s average</span></div>`;
    const tip = s.mode === 'sprint' ? tipCard(pickTip()) : '';
    show(`<div class="screen results">
      <header class="hdr"><h1>${s.mode === 'sprint' ? 'Sprint' : 'Practice'} · ${LN[s.lvl]}</h1></header>
      ${x.newBest ? '<div class="best">🎉 New personal best!</div>' : ''}
      ${head}
      <div class="bands"><span class="b-B">${c.B} Bullseye</span><span class="b-C">${c.C} Close</span><span class="b-O">${c.O} Off</span></div>
      ${x.suggest ? `<div class="card hint">You stayed on the top step all session. Ready for <b>${LN[x.suggest]}</b>?<button data-act="set" data-k="level" data-v="${x.suggest}" data-then="home">Switch to ${LN[x.suggest]}</button></div>` : ''}
      ${tip}
      <div class="row2"><button class="primary" data-act="start" data-mode="${s.mode}" ${s.weak ? 'data-weak="1"' : ''}>Go again</button><button data-act="go" data-to="home">Home</button></div>
      <h2>Your answers</h2>
      <ol class="review">${pr.map((p) => `<li class="b-${p.b}"><div class="rq">${esc(p.q || tname(p.t))}</div>
        <div class="ra">You: ${p.y === null ? 'skipped' : MM.fmtAns(p.y)} · Actual: ${MM.fmtAns(p.a)} ${esc(p.u)} · ${(p.ms / 1000).toFixed(1)}s</div></li>`).join('')}</ol>
    </div>`);
  }

  // ---------------------------------------------------------------- Progress
  let progLevel = null, openType = null;
  function renderProgress() {
    const L = progLevel || data.settings.level;
    const ans = answersAt(L), bt = byType(ans);
    const sessions = data.sessions.filter((s) => s.lvl === L);
    const bars = MM.AREAS.map((area) => {
      const ts = MM.TYPES.filter((t) => t.area === area);
      const rows = ts.map((t) => ({ t, m: mastery(bt[t.id]), n: (bt[t.id] || []).length }))
        .sort((a, b) => (a.m === null) - (b.m === null) || (a.m || 0) - (b.m || 0));
      return `<h3>${area}</h3>` + rows.map(({ t, m, n }) => {
        let detail = '';
        if (openType === t.id && n) {
          const arr = bt[t.id];
          // Mastery trend: mastery after each week with answers
          const weeks = [];
          let lastWk = null;
          arr.forEach((a, i) => { const wk = Math.floor(a.ts / (7 * 864e5)); if (wk !== lastWk) weeks.push(i); else weeks[weeks.length - 1] = i; lastWk = wk; });
          const trend = weeks.map((i) => mastery(arr.slice(0, i + 1)));
          const bi = bias(arr.slice(-30));
          detail = `<div class="detail">${chart(trend, (v) => v, 'Mastery by week')}
            <p>Last 30: accuracy ${pct(accuracy(arr.slice(-30)))}, ${avgSec(arr.slice(-30)).toFixed(1)}s average${bi !== null ? `, tends to run ${Math.abs(bi).toFixed(1)}% ${bi > 0 ? 'high' : 'low'}` : ''}. Adaptive step ${(data.adapt[L][t.id] || { st: 2 }).st}/5.</p></div>`;
        }
        return `<button class="bar" data-act="type" data-id="${t.id}"><span class="bn">${esc(t.name)}</span>
          <span class="bt"><span class="bf" style="width:${m || 0}%"></span></span><span class="bv">${m === null ? '—' : m}</span></button>${detail}`;
      }).join('');
    }).join('');
    const sprints = sessions.filter((s) => s.mode === 'sprint');
    const answered = sessions.filter((s) => s.pr.some((p) => p.y !== null));
    show(`<div class="screen progress">
      <header class="hdr"><button class="ghost" data-act="go" data-to="home">‹ Home</button><h1>Progress</h1></header>
      ${levelSeg('plevel', L)}
      <div class="stats"><div><b>${ans.length}</b><span>problems at ${LN[L]}</span></div><div><b>${streak()}</b><span>day streak</span></div><div><b>${pct(accuracy(ans.slice(-200)))}</b><span>recent accuracy</span></div></div>
      <h2>Mastery <small>last 30 answers per type, weakest first. Tap one for its trend.</small></h2>
      <div class="bars">${bars}</div>
      <h2>Over time</h2>
      ${chart(sprints.map((s) => s.pts), (v) => v, 'Sprint score')}
      ${chart(sessions.map((s) => accuracy(s.pr) * 100), (v) => Math.round(v) + '%', 'Accuracy')}
      ${chart(sessions.map((s) => avgSec(s.pr)), (v) => v.toFixed(1) + 's', 'Average answer time')}
      ${chart(answered.map((s) => bias(s.pr)).filter((v) => v !== null), (v) => (v > 0 ? '+' : '') + v.toFixed(1) + '%', 'High / low bias (above 0 = you guess high)')}
    </div>`);
  }

  // ---------------------------------------------------------------- Shortcuts
  function renderShortcuts() {
    show(`<div class="screen shortcuts">
      <header class="hdr"><button class="ghost" data-act="go" data-to="home">‹ Home</button><h1>Shortcuts</h1></header>
      <p class="muted">These show up every ${TIP_EVERY} problems in Practice and after each sprint, favouring the ones that help your weakest types.</p>
      ${TIPS.map((t) => `<div class="tip"><h3>${esc(t.title)}</h3><p>${esc(t.how)}</p><p class="ex">${esc(t.ex)}</p>
        <p class="helps">Helps with: ${t.helps[0] === '*' ? 'everything' : t.helps.map(tname).map(esc).join(', ')}</p></div>`).join('')}
    </div>`);
  }

  // ---------------------------------------------------------------- Settings
  function renderSettings() {
    const S = data.settings;
    const types = MM.AREAS.map((area) => `<h3>${area}</h3>` + MM.TYPES.filter((t) => t.area === area).map((t) =>
      `<label class="chk"><input type="checkbox" data-act="ttype" data-id="${t.id}" ${S.types[t.id] ? 'checked' : ''}> ${esc(t.name)}${t.estimate ? ' <small>estimate</small>' : ''}${t.optional ? ' <small>exact answers</small>' : ''}</label>`).join('')).join('');
    show(`<div class="screen settings">
      <header class="hdr"><button class="ghost" data-act="go" data-to="home">‹ Home</button><h1>Settings</h1></header>
      <div class="label">Level</div>${levelSeg('level', S.level)}
      <div class="label">Tolerance</div>${seg('tol', [['loose', 'Loose'], ['standard', 'Standard'], ['tight', 'Tight']], S.tol)}
      <p class="muted small">Standard: Bullseye within 0.5%, Close within 2%. Loose doubles both, Tight halves them. Estimate types get double.</p>
      <label class="chk big"><input type="checkbox" data-act="adaptive" ${S.adaptive ? 'checked' : ''}> Adaptive difficulty <small>steps numbers up or down within your level</small></label>
      <div class="label">Problem types <button class="link" data-act="alltypes" data-on="1">All on</button> <button class="link" data-act="alltypes" data-on="0">All off</button></div>
      <div class="types">${types}</div>
      <div class="label">Your data</div>
      <p class="muted small">Scores are saved on this phone only. Clearing the browser's data for this app erases them, so export a backup now and then.</p>
      <div class="row2"><button data-act="export">Export backup</button><button data-act="import">Import backup</button></div>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
      <button class="danger" data-act="erase">Erase all data</button>
      <p class="muted small center">Works offline once installed. Version ${window.APP_VERSION}.</p>
    </div>`);
    document.getElementById('importFile').addEventListener('change', importFile);
  }
  function exportData() {
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mental-math-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function importFile(e) {
    const f = e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
        if (!d || d.v !== 1 || !Array.isArray(d.sessions)) throw new Error('bad');
        if (!confirm(`Replace your current data with this backup (${d.sessions.length} sessions)?`)) return;
        data = normalize(d); save(); toast('Backup restored'); renderSettings();
      } catch (err) { toast('That file is not a Mental Math backup.'); }
    };
    rd.readAsText(f);
  }

  // ---------------------------------------------------------------- Events
  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) { if (screen === 'play' && run && e.target.closest('.fb')) press('tap'); return; }
    const act = el.dataset.act;
    if (act === 'key') return press(el.dataset.k);
    if (act === 'start') return startSession(el.dataset.mode, el.dataset.weak === '1');
    if (act === 'go') { if (el.dataset.to === 'home') { screen = 'home'; return renderHome(); } return go(el.dataset.to); }
    if (act === 'stop') return finish(false);
    if (act === 'set') {
      const k = el.dataset.k, v = el.dataset.v;
      if (k === 'plevel') { progLevel = v; openType = null; return renderProgress(); }
      data.settings[k] = v; save();
      if (el.dataset.then === 'home' || screen === 'home') { screen = 'home'; return renderHome(); }
      return renderSettings();
    }
    if (act === 'type') { openType = openType === el.dataset.id ? null : el.dataset.id; return renderProgress(); }
    if (act === 'ttype') { data.settings.types[el.dataset.id] = el.checked; return save(); }
    if (act === 'adaptive') { data.settings.adaptive = el.checked; return save(); }
    if (act === 'alltypes') { MM.TYPES.forEach((t) => (data.settings.types[t.id] = el.dataset.on === '1' && !t.optional)); save(); return renderSettings(); }
    if (act === 'export') return exportData();
    if (act === 'import') return document.getElementById('importFile').click();
    if (act === 'erase') {
      if (confirm('Erase all scores, progress and settings on this phone? Export a backup first if you want to keep them.')) {
        data = defaults(); save(); toast('All data erased'); renderSettings();
      }
      return;
    }
    if (act === 'install' && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderHome(); }); }
  });
  document.addEventListener('keydown', (e) => {
    if (screen !== 'play' || !run) return;
    const map = { Backspace: 'back', Enter: 'enter', '-': '-', '.': '.', ',': '.', Escape: 'skip' };
    const k = /^\d$/.test(e.key) ? e.key : map[e.key];
    if (k) { e.preventDefault(); press(k); }
  });

  // ---------------------------------------------------------------- Offline
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded || run) return; reloaded = true; location.reload();
    });
  }

  history.replaceState({ s: 'home' }, '');
  renderHome();
})();
