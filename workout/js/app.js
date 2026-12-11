/* Workout tracker: today, session logging, history, plan and settings. All data stays on this phone. */
(function () {
  'use strict';
  const P = window.PLAN, EX = P.EX, DAYS = P.DAYS;
  const app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SYM = [['none', 'None'], ['better', 'Better'], ['same', 'Same as usual'], ['worse', 'Worse']];
  const SYM_NAME = Object.fromEntries(SYM);

  // ---------------------------------------------------------------- Storage
  const KEY = 'workoutTracker.v1';
  function defaults() {
    return { v: 1, settings: { unit: 'kg', introLegs: false, restTimer: true, wake: true }, sessions: [], active: null };
  }
  function normalize(d) {
    const def = defaults();
    if (!d || d.v !== 1) return def;
    d.settings = Object.assign(def.settings, d.settings || {});
    d.sessions = Array.isArray(d.sessions) ? d.sessions : [];
    if (d.active && !Array.isArray(d.active.ex)) d.active = null;
    return d;
  }
  function load() { try { return normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return defaults(); } }
  let data = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) {
      toast('Could not save. Phone storage may be full: export a backup in Settings.');
      return false;
    }
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------------------------------------------------------------- Helpers
  const pad2 = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (s, opt) => parseDate(s).toLocaleDateString(undefined, opt || { weekday: 'short', day: 'numeric', month: 'short' });
  const mondayOf = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const dur = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; };
  const clock = (sec) => Math.floor(sec / 60) + ':' + pad2(Math.floor(sec % 60));
  const restText = (r) => (r[0] === r[1] ? clock(r[0]) : r[1] >= 120 && r[0] % 60 === 0 && r[1] % 60 === 0 ? (r[0] / 60) + '–' + (r[1] / 60) + ' min' : r[0] + '–' + r[1] + ' s');
  const num = (v) => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const fmtN = (n) => (n == null ? '' : String(Math.round(n * 100) / 100));
  const dayById = (id) => DAYS.find((d) => d.id === id);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const finished = () => data.sessions.filter((s) => s.end).sort((a, b) => (a.date === b.date ? a.start - b.start : a.date < b.date ? -1 : 1));

  function hasData(st) { return st.r != null || st.rL != null || st.rR != null || st.l != null || st.lL != null || st.lR != null; }
  function working(ex) { return ex.sets.filter((s) => !s.wu && hasData(s)); }
  function loadLabel(ex, unit) {
    if (ex.kind === 'assist') return 'Assist ' + unit;
    return unit + (ex.perHand ? ' / hand' : '');
  }
  function fmtLoad(v, ex, unit) {
    if (v == null) return '';
    if (v === 0) return ex.kind === 'assist' ? 'no assist' : 'BW';
    return fmtN(v) + (ex.kind === 'assist' ? ' assist' : '');
  }
  function fmtSet(st, ex, unit) {
    const rir = st.rir != null ? ' @' + fmtN(st.rir) : '';
    if (ex.kind === 'uni') {
      const side = (l, r) => (r == null ? '–' : fmtN(r)) + (l ? '×' + fmtLoad(l, ex, unit) : l === 0 ? ' BW' : '');
      return 'L ' + side(st.lL, st.rL) + ' / R ' + side(st.lR, st.rR) + rir;
    }
    const l = fmtLoad(st.l, ex, unit);
    return (l ? l + ' × ' : '') + (st.r == null ? '–' : fmtN(st.r)) + rir;
  }

  // Most recent earlier session containing this exercise with working sets
  function previous(exId, before) {
    const list = finished().filter((s) => s !== before && (!before || !before.end || s.date < before.date || (s.date === before.date && s.start < before.start)));
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i].ex.find((x) => x.id === exId);
      if (e && working(e).length) return { s: list[i], e };
    }
    return null;
  }

  function hint(ex, sess) {
    const pv = previous(ex.id, sess);
    if (!pv) return { cls: '', text: 'No history yet. Find a comfortable, symptom-tolerated load and record a baseline.' };
    const ws = working(pv.e), top = ex.reps[1];
    const worse = pv.s.sym && pv.s.sym.during === 'worse' || pv.s.next && pv.s.next.status === 'worse';
    if (worse) return { cls: 'warn', text: 'Back or leg symptoms were worse after that session. Hold or reduce load or volume today.' };
    const allTop = ws.length >= (pv.e.planned || ex.sets) && ws.every((s) =>
      ex.kind === 'uni' ? (s.rL || 0) >= top && (s.rR || 0) >= top : (s.r || 0) >= top);
    const uniNote = ex.kind === 'uni' ? ' Change one thing at a time (depth, reps, sets or load), only if symptoms stayed at baseline for 24 h.' : '';
    if (allTop) {
      if (ex.kind === 'assist') return { cls: 'up', text: 'Every set hit ' + top + '. Try slightly less assistance and work back up from ' + ex.reps[0] + '.' };
      return { cls: 'up', text: 'Every set hit ' + top + '. Add the smallest weight step and work back up from ' + ex.reps[0] + '.' + uniNote };
    }
    return { cls: '', text: 'Same load; add a rep where you can with clean form.' + uniNote };
  }

  // ---------------------------------------------------------------- Sessions
  function exInstance(id, setsOverride) {
    const d = EX[id] || {};
    const n = setsOverride != null ? setsOverride : d.sets || 3;
    const e = { id, name: d.name, kind: d.kind || 'std', perHand: !!d.db, reps: d.reps || [8, 12], rest: d.rest || [60, 120],
      rir: d.rir || '1–2', planned: n, sets: [], note: '' };
    const pv = previous(id, null);
    if (pv) e.perHand = !!pv.e.perHand;
    for (let i = 0; i < n; i++) e.sets.push({ wu: false });
    return e;
  }
  function plannedSets(day, id) {
    const d = EX[id];
    return day.id === 'wed' && d.introSets && data.settings.introLegs ? d.introSets : d.sets;
  }
  function newSession(dayId) {
    const day = dayById(dayId);
    const s = { id: uid(), day: day.id, title: day.title, date: isoDate(new Date()), start: Date.now(), end: null,
      unit: data.settings.unit, ex: [], sym: { during: '', note: '' }, next: { status: '', note: '', at: null }, note: '' };
    day.ex.filter((id) => !EX[id].optional).forEach((id) => s.ex.push(exInstance(id, plannedSets(day, id))));
    return s;
  }
  function plannedForDay(day) { return day.ex.filter((id) => !EX[id].optional).reduce((n, id) => n + plannedSets(day, id), 0); }

  // ---------------------------------------------------------------- Navigation
  let screen = 'today', viewId = null, exView = null, histTab = 'sessions', chartMode = 'load', openCue = {};
  function go(to, id) {
    screen = to; viewId = id || null;
    if (to === 'exercise') exView = id;
    history.pushState({ s: to }, '');
    render(); window.scrollTo(0, 0);
  }
  window.addEventListener('popstate', () => {
    if (screen === 'exercise' || screen === 'view') screen = 'history'; else screen = 'today';
    render();
  });
  function show(html) {
    const tabs = [['today', 'Today'], ['history', 'History'], ['plan', 'Plan'], ['settings', 'Settings']];
    const cur = screen === 'session' ? 'today' : screen === 'view' || screen === 'exercise' ? 'history' : screen;
    app.innerHTML = html + `<nav class="tabs">${tabs.map(([k, l]) => `<button data-act="tab" data-to="${k}" class="${cur === k ? 'on' : ''}">${l}</button>`).join('')}</nav>`;
    updateTimers();
  }
  function render() {
    if (screen === 'session' && !data.active) screen = 'today';
    ({ today: renderToday, session: () => renderEditor(data.active, true), view: renderView, history: renderHistory,
      exercise: renderExercise, plan: renderPlan, settings: renderSettings }[screen] || renderToday)();
    wake();
  }

  // ---------------------------------------------------------------- Today
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (screen === 'today') render(); });
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  function weekSummary() {
    const mon = mondayOf(new Date()), from = isoDate(mon), to = new Date(mon); to.setDate(to.getDate() + 6);
    const toS = isoDate(to);
    const inWeek = finished().filter((s) => s.date >= from && s.date <= toS);
    return DAYS.map((d) => {
      const ss = inWeek.filter((s) => s.day === d.id);
      const done = ss.reduce((n, s) => n + s.ex.reduce((m, e) => m + working(e).length, 0), 0);
      return { d, ss, done, planned: plannedForDay(d) };
    });
  }
  function followUp() {
    const now = Date.now();
    return finished().filter((s) => !s.next.status && now - s.end > 18 * 3600e3 && now - s.end < 4 * 86400e3).pop();
  }
  function symButtons(act, cur, extra) {
    return `<div class="seg wrap">${SYM.map(([k, l]) => `<button data-act="${act}" data-v="${k}" ${extra || ''} class="${cur === k ? 'on' : ''} s-${k}">${l}</button>`).join('')}</div>`;
  }

  function renderToday() {
    const today = new Date(), dow = today.getDay();
    const td = DAYS.find((d) => d.dow === dow);
    const wk = weekSummary(), fu = followUp();
    const tot = wk.reduce((a, w) => [a[0] + w.done, a[1] + w.planned], [0, 0]);
    let main;
    if (data.active) {
      const a = data.active;
      main = `<button class="big primary" data-act="resume">Resume ${esc(a.title)}<small>Started ${new Date(a.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small></button>`;
    } else if (td) {
      const doneToday = wk.find((w) => w.d.id === td.id).ss.some((s) => s.date === isoDate(today));
      main = `<button class="big primary" data-act="start" data-day="${td.id}">${doneToday ? 'Log another ' : 'Start '}${esc(td.title)}
        <small>${td.name} · ${plannedForDay(td)} working sets · ${esc(td.emphasis)}</small></button>`;
    } else {
      main = `<section class="card"><h2>Rest day</h2><p class="muted">No resistance training today. Comfortable walking or gentle mobility is fine if it doesn't worsen symptoms.</p></section>`;
    }
    const others = DAYS.filter((d) => d !== td).map((d) =>
      `<button class="row-btn" data-act="start" data-day="${d.id}" ${data.active ? 'disabled' : ''}><b>${d.name.slice(0, 3)}</b> ${esc(d.title)}<span>${plannedForDay(d)} sets</span></button>`).join('');
    show(`<div class="screen">
      <header class="hdr"><h1>Workout</h1><span class="muted">${today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}</span></header>
      ${fu ? `<section class="card follow"><h2>24-hour check-in</h2>
        <p>${esc(fu.title)} on ${fmtDate(fu.date)}: how have your back and leg symptoms been since?</p>
        ${symButtons('fu', '', `data-id="${fu.id}"`)}</section>` : ''}
      ${main}
      <section class="card"><h2>This week <small>${tot[0]} of ${tot[1]} working sets</small></h2>
        <div class="week">${wk.map((w) => `<div class="${w.ss.length ? 'done' : ''} ${td && w.d.id === td.id ? 'now' : ''}">
          <b>${w.d.name.slice(0, 3)}</b><span>${w.ss.length ? '✓' : '·'}</span><small>${w.done}/${w.planned}</small></div>`).join('')}</div>
      </section>
      <h3>${data.active ? 'Finish the open session to start another' : 'Or start a different day'}</h3>
      <div class="list">${others}</div>
      ${!standalone() ? (installEvt ? '<button class="install" data-act="install">Install on this phone</button>'
        : '<p class="muted center small">To install: open the browser menu (⋮) and tap <b>Add to Home screen</b> or <b>Install app</b>.</p>') : ''}
    </div>`);
  }

  // ---------------------------------------------------------------- Session editor (live or past)
  function placeholder(ex, sess, i, wu) {
    if (wu) return {};
    const pv = previous(ex.id, sess);
    if (!pv) return {};
    const ws = working(pv.e);
    const idx = ex.sets.filter((s) => !s.wu).indexOf(ex.sets.filter((s) => !s.wu)[i]);
    return ws[Math.min(idx, ws.length - 1)] || {};
  }
  function inp(f, v, ph, ei, si, cls) {
    return `<input class="${cls || ''}" inputmode="decimal" autocomplete="off" data-ei="${ei}" data-si="${si}" data-f="${f}" value="${esc(fmtN(v))}" placeholder="${esc(ph == null ? '' : ph === 0 ? '0' : fmtN(ph))}">`;
  }
  function setRow(ex, sess, st, ei, si, wIdx) {
    const ph = placeholder(ex, sess, wIdx, st.wu);
    const label = st.wu ? 'W' : String(wIdx + 1);
    const tick = `<button class="tick ${st.done ? 'on' : ''}" data-act="tick" data-ei="${ei}" data-si="${si}" aria-label="Set done">✓</button>`;
    const del = `<button class="x" data-act="delset" data-ei="${ei}" data-si="${si}" aria-label="Remove set">×</button>`;
    if (ex.kind === 'uni') {
      return `<div class="set uni ${st.wu ? 'wu' : ''} ${st.done ? 'done' : ''}"><span class="n">${label}</span>
        <span class="side">L</span>${inp('lL', st.lL, ph.lL, ei, si)}${inp('rL', st.rL, ph.rL, ei, si)}
        ${inp('rir', st.rir, ph.rir, ei, si, 'rir')}${tick}
        <span></span><span class="side">R</span>${inp('lR', st.lR, ph.lR, ei, si)}${inp('rR', st.rR, ph.rR, ei, si)}<span></span>${del}</div>`;
    }
    return `<div class="set ${st.wu ? 'wu' : ''} ${st.done ? 'done' : ''}"><span class="n">${label}</span>
      ${inp('l', st.l, ph.l, ei, si)}${inp('r', st.r, ph.r, ei, si)}${inp('rir', st.rir, ph.rir, ei, si, 'rir')}${tick}${del}</div>`;
  }
  function exCard(ex, sess, ei) {
    const pv = previous(ex.id, sess);
    const h = hint(ex, sess);
    const def = EX[ex.id] || {};
    const wu = ex.sets.map((s, i) => [s, i]).filter(([s]) => s.wu);
    const wk = ex.sets.map((s, i) => [s, i]).filter(([s]) => !s.wu);
    const unit = sess.unit;
    const head = ex.kind === 'uni'
      ? `<div class="set head uni"><span></span><span></span><span>${esc(loadLabel(ex, unit))}</span><span>Reps</span><span>RIR</span></div>`
      : `<div class="set head"><span></span><span>${esc(loadLabel(ex, unit))}</span><span>Reps</span><span>RIR</span></div>`;
    return `<section class="card ex" id="ex-${ei}">
      <div class="ex-h"><h2>${esc(ex.name)}</h2><button class="link" data-act="cue" data-id="${esc(ex.id)}">${openCue[ex.id] ? 'Hide' : 'Cue'}</button></div>
      <p class="rx">${ex.planned} × ${ex.reps[0]}–${ex.reps[1]}${ex.kind === 'uni' ? ' per leg' : ''} · RIR ${esc(ex.rir)} · rest ${restText(ex.rest)}</p>
      ${openCue[ex.id] && def.cue ? `<p class="cue">${esc(def.cue)}</p>` : ''}
      ${pv ? `<p class="last">Last (${fmtDate(pv.s.date, { day: 'numeric', month: 'short' })}): ${working(pv.e).map((s) => esc(fmtSet(s, pv.e, pv.s.unit))).join(' · ')}</p>` : ''}
      <p class="hint ${h.cls}">${esc(h.text)}</p>
      ${ex.kind === 'std' ? `<label class="mini"><input type="checkbox" data-act="perhand" data-ei="${ei}" ${ex.perHand ? 'checked' : ''}> Load is per hand (dumbbells)</label>` : ''}
      ${ex.kind === 'assist' ? '<p class="small muted">Enter the assistance weight. Less assistance = harder.</p>' : ''}
      ${head}
      ${wu.length ? '<div class="grp">Warm-up</div>' + wu.map(([s, i]) => setRow(ex, sess, s, ei, i, 0)).join('') + '<div class="grp">Working</div>' : ''}
      ${wk.map(([s, i], k) => setRow(ex, sess, s, ei, i, k)).join('')}
      <div class="ex-btns"><button data-act="addset" data-ei="${ei}">+ Set</button><button data-act="addwu" data-ei="${ei}">+ Warm-up</button>
        <button data-act="delex" data-ei="${ei}" class="muted">Remove</button></div>
      <input class="note" data-ei="${ei}" data-f="note" placeholder="Note (setup, machine, how it felt)" value="${esc(ex.note)}">
    </section>`;
  }
  function renderEditor(sess, live) {
    if (!sess) return renderToday();
    const day = dayById(sess.day);
    const optional = day ? day.ex.filter((id) => EX[id].optional && !sess.ex.some((e) => e.id === id)) : [];
    const done = sess.ex.reduce((n, e) => n + working(e).length, 0), planned = sess.ex.reduce((n, e) => n + e.planned, 0);
    show(`<div class="screen session">
      <header class="hdr sticky"><div><h1>${esc(sess.title)}</h1>
        <span class="muted small">${live ? `<span id="elapsed"></span> · ` : fmtDate(sess.date) + ' · '}${done}/${planned} sets</span></div>
        ${live ? '<button class="pill primary" data-act="finish">Finish</button>' : '<button class="pill" data-act="tab" data-to="history">Done</button>'}</header>
      ${live && day ? `<details class="card"><summary><b>Warm-up</b> and today's goal</summary><p>${esc(day.warmup)}</p><p>${esc(day.goal)}</p>
        <p class="small warn">${esc(P.PRECAUTION)}</p></details>` : ''}
      ${!live ? `<label class="card mini">Date <input type="date" data-f="date" value="${esc(sess.date)}"></label>` : ''}
      ${sess.ex.map((e, i) => exCard(e, sess, i)).join('')}
      ${optional.map((id) => `<button class="row-btn opt" data-act="addopt" data-id="${id}">+ Optional: <b>${esc(EX[id].name)}</b><span>${EX[id].sets}–3 × ${EX[id].reps.join('–')}</span></button>`).join('')}
      <button class="row-btn" data-act="addex">+ Add another exercise or swap</button>
      <section class="card"><h2>Back and leg symptoms</h2>
        <p class="small muted">During training, compared with your usual baseline</p>
        ${symButtons('sym', sess.sym.during)}
        <h3>Next 24 hours</h3>
        ${symButtons('next', sess.next.status)}
        <textarea data-f="symnote" rows="2" placeholder="Pain, discomfort, tendon soreness, radiating symptoms">${esc(sess.sym.note)}</textarea>
        <textarea data-f="nextnote" rows="2" placeholder="Next-day notes">${esc(sess.next.note)}</textarea>
      </section>
      <section class="card"><h2>Session notes</h2>
        <textarea data-f="snote" rows="2" placeholder="Energy, sleep, deviations from the plan">${esc(sess.note)}</textarea>
        ${!live && sess.end ? `<p class="small muted">Duration ${dur(sess.end - sess.start)}</p>` : ''}</section>
      ${live ? '<button class="big primary" data-act="finish">Finish workout</button><button class="danger" data-act="discard">Discard this session</button>'
        : `<button class="danger" data-act="delsess" data-id="${sess.id}">Delete this session</button>`}
      <div id="rest" class="rest hidden"></div>
    </div>`);
  }
  function curSess() { return screen === 'session' ? data.active : data.sessions.find((s) => s.id === viewId); }

  // Picker for extra exercises
  function renderPicker() {
    const sess = curSess();
    const groups = [['From the plan', Object.keys(EX).filter((id) => !EX[id].alt)], ['Swaps, alternatives and fallback', Object.keys(EX).filter((id) => EX[id].alt)]];
    const custom = [...new Set(data.sessions.concat(data.active ? [data.active] : []).flatMap((s) => s.ex).filter((e) => e.id.startsWith('custom:')).map((e) => e.id))];
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.innerHTML = `<div class="sheet-in"><div class="hdr"><h2>Add exercise</h2><button class="pill" data-act="closesheet">Close</button></div>
      ${groups.map(([g, ids]) => `<h3>${g}</h3>` + ids.map((id) => `<button class="row-btn" data-act="pick" data-id="${id}">${esc(EX[id].name)}<span>${EX[id].sets} × ${EX[id].reps.join('–')}${EX[id].kind === 'uni' ? '/leg' : ''}</span></button>`).join('')).join('')}
      ${custom.length ? '<h3>Your exercises</h3>' + custom.map((id) => `<button class="row-btn" data-act="pick" data-id="${esc(id)}">${esc(lookupName(id))}</button>`).join('') : ''}
      <h3>New exercise</h3>
      <input id="cname" placeholder="Exercise name">
      <div class="seg" id="ckind"><button class="on" data-act="ckind" data-v="std">Normal</button><button data-act="ckind" data-v="uni">Per leg/side</button><button data-act="ckind" data-v="assist">Assisted</button></div>
      <button class="big primary" data-act="addcustom">Add</button></div>`;
    document.body.appendChild(sheet);
    void sess;
  }
  function lookupName(id) {
    for (const s of data.sessions.concat(data.active ? [data.active] : [])) { const e = s.ex.find((x) => x.id === id); if (e) return e.name; }
    return id;
  }
  function customInstance(id) {
    let src = null;
    for (const s of data.sessions) { const e = s.ex.find((x) => x.id === id); if (e) src = e; }
    if (!src) return null;
    const n = Math.max(1, working(src).length || src.planned || 3);
    return { id, name: src.name, kind: src.kind, perHand: src.perHand, reps: src.reps, rest: src.rest, rir: src.rir, planned: n,
      sets: Array.from({ length: n }, () => ({ wu: false })), note: '' };
  }

  // ---------------------------------------------------------------- Rest timer and elapsed clock
  let rest = null, buzzed = false, wakeLock = null;
  function startRest(ex) {
    if (!data.settings.restTimer) return;
    rest = { at: Date.now(), target: ex.rest[0], max: ex.rest[1], name: ex.name }; buzzed = false;
    updateTimers();
  }
  function updateTimers() {
    const el = document.getElementById('elapsed');
    if (el && data.active) {
      const t = Math.floor((Date.now() - data.active.start) / 1000), h = Math.floor(t / 3600);
      el.textContent = (h ? h + ':' + pad2(Math.floor(t / 60) % 60) : Math.floor(t / 60)) + ':' + pad2(t % 60);
    }
    const r = document.getElementById('rest');
    if (!r) return;
    if (!rest || screen !== 'session') { r.className = 'rest hidden'; return; }
    const t = (Date.now() - rest.at) / 1000;
    if (t >= rest.target && !buzzed) { buzzed = true; if (navigator.vibrate) navigator.vibrate([250, 120, 250]); }
    r.className = 'rest' + (t >= rest.target ? ' ready' : '');
    const pct = Math.min(100, (t / rest.target) * 100);
    r.innerHTML = `<div class="rest-bar" style="width:${pct}%"></div><span>Rest <b>${clock(t)}</b> / ${restText([rest.target, rest.max])}</span>
      <button data-act="rest30">+30 s</button><button data-act="restoff">Done</button>`;
  }
  setInterval(updateTimers, 1000);
  async function wake() {
    const want = screen === 'session' && data.active && data.settings.wake && 'wakeLock' in navigator && document.visibilityState === 'visible';
    try {
      if (want && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
      if (!want && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (e) { wakeLock = null; }
  }
  document.addEventListener('visibilitychange', wake);

  // ---------------------------------------------------------------- History
  function renderHistory() {
    const list = finished().slice().reverse();
    let body;
    if (histTab === 'sessions') {
      if (!list.length) body = '<p class="muted">Finished workouts show up here.</p>';
      else {
        let wk = '', out = '';
        for (const s of list) {
          const w = isoDate(mondayOf(parseDate(s.date)));
          if (w !== wk) { wk = w; out += `<h3>Week of ${fmtDate(w, { day: 'numeric', month: 'short', year: 'numeric' })}</h3>`; }
          const n = s.ex.reduce((m, e) => m + working(e).length, 0);
          const sym = s.sym.during ? `<i class="sym s-${s.sym.during}">${SYM_NAME[s.sym.during]}</i>` : '';
          const nx = s.next.status ? `<i class="sym s-${s.next.status}">24 h: ${SYM_NAME[s.next.status]}</i>` : '';
          out += `<button class="row-btn" data-act="view" data-id="${s.id}"><b>${fmtDate(s.date)}</b> ${esc(s.title)}
            <span>${n} sets · ${dur(s.end - s.start)}</span>${sym || nx ? `<em>${sym}${nx}</em>` : ''}</button>`;
        }
        body = out;
      }
    } else {
      const seen = new Map();
      for (const s of list) for (const e of s.ex) if (working(e).length && !seen.has(e.id)) seen.set(e.id, { e, s });
      body = seen.size ? [...seen.values()].map(({ e, s }) => `<button class="row-btn" data-act="exview" data-id="${esc(e.id)}">${esc(e.name)}
        <span>Last ${fmtDate(s.date, { day: 'numeric', month: 'short' })}: ${esc(fmtSet(bestSet(e), e, s.unit))}</span></button>`).join('')
        : '<p class="muted">Exercises you log show up here, with a chart of your progress.</p>';
    }
    show(`<div class="screen"><header class="hdr"><h1>History</h1></header>
      <div class="seg"><button data-act="htab" data-v="sessions" class="${histTab === 'sessions' ? 'on' : ''}">Sessions</button>
        <button data-act="htab" data-v="exercises" class="${histTab === 'exercises' ? 'on' : ''}">Exercises</button></div>
      <div class="list">${body}</div></div>`);
  }
  function topLoad(e) {
    const vals = working(e).flatMap((s) => (e.kind === 'uni' ? [s.lL, s.lR] : [s.l])).filter((v) => v != null);
    if (!vals.length) return null;
    return e.kind === 'assist' ? Math.min(...vals) : Math.max(...vals);
  }
  function totalReps(e) { return working(e).reduce((n, s) => n + (e.kind === 'uni' ? (s.rL || 0) + (s.rR || 0) : s.r || 0), 0); }
  function bestSet(e) {
    const ws = working(e), t = topLoad(e);
    const cand = ws.filter((s) => t == null || (e.kind === 'uni' ? s.lL === t || s.lR === t : s.l === t));
    return cand.sort((a, b) => totalReps({ kind: e.kind, sets: [b] }) - totalReps({ kind: e.kind, sets: [a] }))[0] || ws[0];
  }
  function chart(points, label, sub) {
    if (points.length < 2) return `<div class="chart empty">${points.length ? 'Log this exercise again to see a trend.' : 'No data yet.'}</div>`;
    const W = 320, H = 120, pd = 14;
    const ys = points.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
    const xy = points.map((p, i) => [pd + (i * (W - 2 * pd)) / (points.length - 1), H - pd - ((p.y - lo) / span) * (H - 2 * pd)]);
    return `<div class="chart"><div class="ch-l">${esc(label)}<span>${esc(sub)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${xy.map((p) => p.join(',')).join(' ')}"/>
      ${xy.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3"/>`).join('')}</svg>
      <div class="ch-x"><span>${fmtDate(points[0].d, { day: 'numeric', month: 'short' })} · ${fmtN(points[0].y)}</span>
        <span>${fmtDate(points[points.length - 1].d, { day: 'numeric', month: 'short' })} · ${fmtN(points[points.length - 1].y)}</span></div></div>`;
  }
  function renderExercise() {
    const rows = finished().map((s) => ({ s, e: s.ex.find((x) => x.id === exView) })).filter((r) => r.e && working(r.e).length);
    if (!rows.length) { screen = 'history'; return renderHistory(); }
    const e0 = rows[rows.length - 1].e;
    const loads = rows.map((r) => ({ d: r.s.date, y: topLoad(r.e) })).filter((p) => p.y != null && !(p.y === 0 && e0.kind !== 'assist'));
    const reps = rows.map((r) => ({ d: r.s.date, y: totalReps(r.e) }));
    const units = [...new Set(rows.map((r) => r.s.unit))].join('/');
    const mode = chartMode === 'load' && loads.length ? 'load' : 'reps';
    const c = mode === 'load'
      ? chart(loads, e0.kind === 'assist' ? 'Lowest assistance (' + units + ')' : 'Top working load (' + units + (e0.perHand ? ' per hand' : '') + ')',
        e0.kind === 'assist' ? 'Lower is stronger' : 'Heaviest working set each session')
      : chart(reps, 'Total working reps', e0.kind === 'uni' ? 'Both legs added together' : 'All working sets added together');
    const h = hint(e0, { end: Date.now() + 1, date: '9999-12-31', start: 0 });
    show(`<div class="screen"><header class="hdr"><h1 class="sm">${esc(e0.name)}</h1></header>
      <div class="seg"><button data-act="cmode" data-v="load" class="${mode === 'load' ? 'on' : ''}" ${loads.length ? '' : 'disabled'}>Load</button>
        <button data-act="cmode" data-v="reps" class="${mode === 'reps' ? 'on' : ''}">Reps</button></div>
      ${c}
      <p class="hint ${h.cls}">Next time: ${esc(h.text)}</p>
      <div class="list">${rows.slice().reverse().map((r) => `<button class="row-btn" data-act="view" data-id="${r.s.id}"><b>${fmtDate(r.s.date)}</b>
        <span class="sets">${working(r.e).map((s) => esc(fmtSet(s, r.e, r.s.unit))).join('<br>')}</span>
        ${r.e.sets.some((s) => s.wu && hasData(s)) ? `<span class="small muted">Warm-up: ${r.e.sets.filter((s) => s.wu && hasData(s)).map((s) => esc(fmtSet(s, r.e, r.s.unit))).join(' · ')}</span>` : ''}
        ${r.e.note ? `<em>${esc(r.e.note)}</em>` : ''}</button>`).join('')}</div></div>`);
  }
  function renderView() {
    const s = data.sessions.find((x) => x.id === viewId);
    if (!s) { screen = 'history'; return renderHistory(); }
    renderEditor(s, false);
  }

  // ---------------------------------------------------------------- Plan
  function renderPlan() {
    const days = DAYS.map((d) => `<section class="card"><h2>${d.name}: ${esc(d.title)} <small>${esc(d.emphasis)}</small></h2>
      <p class="small">${esc(d.goal)}</p><p class="small muted">Warm-up: ${esc(d.warmup)}</p>
      ${d.ex.map((id) => { const e = EX[id]; return `<div class="pl"><b>${esc(e.name)}${e.optional ? ' (optional)' : ''}</b>
        <span>${d.id === 'wed' && e.introSets ? `${e.sets} (intro ${e.introSets})` : e.optional ? e.sets + '–3' : e.sets} × ${e.reps.join('–')}${e.kind === 'uni' ? ' per leg' : ''} · RIR ${e.rir} · rest ${restText(e.rest)}</span>
        <small>${esc(e.cue)}</small></div>`; }).join('')}</section>`).join('');
    show(`<div class="screen"><header class="hdr"><h1>Plan v${P.VERSION}</h1></header>
      <section class="card warnbox"><h2>Spine precaution</h2><p class="small">${esc(P.PRECAUTION)}</p></section>
      <section class="card"><h2>Effort and progression</h2><ul class="small">
        <li>Upper body: finish working sets around <b>1–2 RIR</b>. Occasional last-set failure on stable isolation moves is fine; never grind or fail free-weight presses.</li>
        <li>Optional shoulder press <b>2–3 RIR</b>. Unilateral leg work about <b>3 RIR</b>, no failure.</li>
        <li><b>Double progression:</b> add reps within the range; once every working set hits the top with clean form, add the smallest weight step and return toward the bottom of the range.</li>
        <li>Weeks 5–6: add reps before load. Weeks 7–8: add load in small steps when all sets hit the top without technique changes or symptoms.</li>
        <li>Warm-up sets are extra and should stay easy. Target 45–60 minutes per session.</li>
        <li>Don't force five days: if sleep, energy, shoulders or back/leg symptoms deteriorate, cut Friday volume or add a midweek rest day.</li></ul></section>
      ${days}
      <section class="card"><h2>Saturday and Sunday: Rest</h2><p class="small">Comfortable walking, ordinary activity or gentle mobility is fine if it doesn't worsen symptoms.</p></section>
    </div>`);
  }

  // ---------------------------------------------------------------- Settings and backup
  function renderSettings() {
    const S = data.settings, n = finished().length;
    show(`<div class="screen"><header class="hdr"><h1>Settings</h1></header>
      <div class="label">Weight unit <small class="muted">(new sessions)</small></div>
      <div class="seg"><button data-act="unit" data-v="kg" class="${S.unit === 'kg' ? 'on' : ''}">kg</button><button data-act="unit" data-v="lb" class="${S.unit === 'lb' ? 'on' : ''}">lb</button></div>
      <label class="chk"><input type="checkbox" data-act="opt" data-k="introLegs" ${S.introLegs ? 'checked' : ''}><span>Wednesday introductory volume<small><br>2 sets per leg for each unilateral exercise (13 total)</small></span></label>
      <label class="chk"><input type="checkbox" data-act="opt" data-k="restTimer" ${S.restTimer ? 'checked' : ''}><span>Rest timer after each set<small><br>Vibrates when the minimum rest is up</small></span></label>
      <label class="chk"><input type="checkbox" data-act="opt" data-k="wake" ${S.wake ? 'checked' : ''}><span>Keep screen on during a workout</span></label>
      <h3>Your data</h3>
      <p class="small muted">${n} workout${n === 1 ? '' : 's'} saved on this phone only. Export a backup now and then: uninstalling the app or clearing browser data erases it.</p>
      <div class="row2"><button data-act="export">Export backup</button><button data-act="import">Import backup</button></div>
      <button class="wide" data-act="csv">Export spreadsheet (CSV)</button>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
      <button class="danger" data-act="erase">Erase all data</button>
      <p class="muted small center">Five-day hypertrophy plan v${P.VERSION} · app ${esc(window.APP_VERSION)} · works offline once installed</p>
    </div>`);
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function exportCSV() {
    const q = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['date', 'workout', 'exercise', 'set_type', 'set_no', 'side', 'load', 'unit', 'load_basis', 'reps', 'rir', 'exercise_note',
      'symptoms_during', 'symptoms_note', 'next_24h', 'next_24h_note', 'session_note', 'duration_min']];
    for (const s of finished()) for (const e of s.ex) {
      let w = 0, u = 0;
      for (const st of e.sets) {
        if (!hasData(st)) continue;
        const no = st.wu ? ++u : ++w;
        const basis = e.kind === 'assist' ? 'assistance' : e.perHand ? 'per hand' : 'total';
        const base = [s.date, s.title, e.name, st.wu ? 'warm-up' : 'working', no];
        const tail = [st.rir, e.note, s.sym.during, s.sym.note, s.next.status, s.next.note, s.note, Math.round((s.end - s.start) / 60000)];
        if (e.kind === 'uni') {
          rows.push(base.concat(['L', st.lL, s.unit, basis, st.rL], tail));
          rows.push(base.concat(['R', st.lR, s.unit, basis, st.rR], tail));
        } else rows.push(base.concat(['', st.l, s.unit, basis, st.r], tail));
      }
    }
    download('workouts-' + isoDate(new Date()) + '.csv', rows.map((r) => r.map(q).join(',')).join('\n'), 'text/csv');
  }

  // ---------------------------------------------------------------- Toast
  let toastT = null;
  function toast(msg) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
  }

  // ---------------------------------------------------------------- Events
  document.addEventListener('input', (e) => {
    const el = e.target, f = el.dataset.f;
    if (!f) return;
    const sess = curSess();
    if (!sess) return;
    if (f === 'note') sess.ex[+el.dataset.ei].note = el.value;
    else if (f === 'symnote') sess.sym.note = el.value;
    else if (f === 'nextnote') sess.next.note = el.value;
    else if (f === 'snote') sess.note = el.value;
    else if (f === 'date') { if (el.value) sess.date = el.value; }
    else if (el.dataset.si != null) {
      const st = sess.ex[+el.dataset.ei].sets[+el.dataset.si];
      st[f] = num(el.value);
    }
    save();
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'importFile' && el.files[0]) {
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (!d || d.v !== 1 || !Array.isArray(d.sessions)) throw new Error('bad');
          if (!confirm('Replace the data on this phone with this backup (' + d.sessions.length + ' workouts)?')) return;
          data = normalize(d); save(); toast('Backup imported'); render();
        } catch (err) { toast('That file is not a workout backup.'); }
      };
      r.readAsText(el.files[0]); el.value = '';
    }
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act, sess = curSess();
    const ex = el.dataset.ei != null && sess ? sess.ex[+el.dataset.ei] : null;
    switch (act) {
      case 'tab': screen = el.dataset.to; history.pushState({}, ''); render(); window.scrollTo(0, 0); return;
      case 'start':
        if (data.active) return toast('Finish or discard the open session first.');
        data.active = newSession(el.dataset.day); rest = null; save(); return go('session');
      case 'resume': return go('session');
      case 'fu': {
        const s = data.sessions.find((x) => x.id === el.dataset.id);
        if (s) { s.next.status = el.dataset.v; s.next.at = Date.now(); save(); toast('Saved. Add details in History if needed.'); render(); }
        return;
      }
      case 'cue': openCue[el.dataset.id] = !openCue[el.dataset.id]; return render();
      case 'tick': {
        const st = ex.sets[+el.dataset.si];
        if (!st.done) {
          const wIdx = ex.sets.filter((s) => !s.wu).indexOf(st);
          const ph = placeholder(ex, sess, wIdx, st.wu);
          for (const f of ex.kind === 'uni' ? ['lL', 'rL', 'lR', 'rR', 'rir'] : ['l', 'r', 'rir']) if (st[f] == null && ph[f] != null) st[f] = ph[f];
          if (ex.kind === 'uni' ? st.rL == null && st.rR == null : st.r == null) return toast('Enter the reps first.');
          st.done = true;
          if (screen === 'session') startRest(ex);
        } else st.done = false;
        save(); return render();
      }
      case 'addset': case 'addwu': {
        const wu = act === 'addwu';
        const st = { wu };
        if (wu) { const i = ex.sets.findIndex((s) => !s.wu); ex.sets.splice(i < 0 ? ex.sets.length : i, 0, st); }
        else ex.sets.push(st);
        save(); return render();
      }
      case 'delset': ex.sets.splice(+el.dataset.si, 1); save(); return render();
      case 'delex':
        if (working(ex).length && !confirm('Remove ' + ex.name + ' and its logged sets from this session?')) return;
        sess.ex.splice(+el.dataset.ei, 1); save(); return render();
      case 'perhand': ex.perHand = el.checked; save(); return;
      case 'addopt': sess.ex.push(exInstance(el.dataset.id)); save(); render(); return scrollToEx(sess.ex.length - 1);
      case 'addex': return renderPicker();
      case 'closesheet': document.querySelector('.sheet')?.remove(); return;
      case 'pick': {
        const id = el.dataset.id, inst = EX[id] ? exInstance(id) : customInstance(id);
        document.querySelector('.sheet')?.remove();
        if (inst) { sess.ex.push(inst); save(); render(); scrollToEx(sess.ex.length - 1); }
        return;
      }
      case 'ckind': document.querySelectorAll('#ckind button').forEach((b) => b.classList.toggle('on', b === el)); return;
      case 'addcustom': {
        const name = (document.getElementById('cname').value || '').trim();
        if (!name) return toast('Type a name first.');
        const kind = document.querySelector('#ckind .on').dataset.v;
        const id = 'custom:' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const inst = customInstance(id) || { id, name, kind, perHand: false, reps: kind === 'uni' ? [10, 12] : [8, 12], rest: [60, 120], rir: kind === 'uni' ? '3+' : '1–2',
          planned: kind === 'uni' ? 2 : 3, sets: Array.from({ length: kind === 'uni' ? 2 : 3 }, () => ({ wu: false })), note: '' };
        document.querySelector('.sheet')?.remove();
        sess.ex.push(inst); save(); render(); return scrollToEx(sess.ex.length - 1);
      }
      case 'sym': sess.sym.during = sess.sym.during === el.dataset.v ? '' : el.dataset.v; save(); return render();
      case 'next': sess.next.status = sess.next.status === el.dataset.v ? '' : el.dataset.v; sess.next.at = Date.now(); save(); return render();
      case 'rest30': if (rest) { rest.target += 30; rest.max = Math.max(rest.max, rest.target); buzzed = false; } return updateTimers();
      case 'restoff': rest = null; return updateTimers();
      case 'finish': {
        const a = data.active;
        a.ex.forEach((x) => { x.sets = x.sets.filter(hasData); });
        a.ex = a.ex.filter((x) => x.sets.length);
        if (!a.ex.length) {
          if (!confirm('Nothing is logged yet. Discard this session?')) { render(); return; }
          data.active = null; save(); screen = 'today'; return render();
        }
        a.end = Date.now(); data.sessions.push(a); data.active = null; rest = null; save();
        toast('Workout saved · ' + dur(a.end - a.start));
        screen = 'view'; viewId = a.id; render(); window.scrollTo(0, 0); return;
      }
      case 'discard':
        if (!confirm('Discard this session? Logged sets will be lost.')) return;
        data.active = null; rest = null; save(); screen = 'today'; return render();
      case 'delsess':
        if (!confirm('Delete this workout from your history?')) return;
        data.sessions = data.sessions.filter((s) => s.id !== el.dataset.id); save(); screen = 'history'; return render();
      case 'view': return go('view', el.dataset.id);
      case 'exview': return go('exercise', el.dataset.id);
      case 'htab': histTab = el.dataset.v; return render();
      case 'cmode': chartMode = el.dataset.v; return render();
      case 'unit': data.settings.unit = el.dataset.v; save(); return render();
      case 'opt': data.settings[el.dataset.k] = el.checked; save(); return;
      case 'export': return download('workout-backup-' + isoDate(new Date()) + '.json', JSON.stringify(data), 'application/json');
      case 'import': return document.getElementById('importFile').click();
      case 'csv': return exportCSV();
      case 'erase':
        if (confirm('Erase every workout and setting on this phone? Export a backup first if you want to keep them.')) { data = defaults(); save(); toast('All data erased'); render(); }
        return;
      case 'install':
        if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); }
        return;
    }
  });
  function scrollToEx(i) { const n = document.getElementById('ex-' + i); if (n) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

  // ---------------------------------------------------------------- Offline
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded || screen === 'session') return; reloaded = true; location.reload();
    });
  }

  history.replaceState({ s: 'today' }, '');
  if (data.active) screen = 'session';
  render();
  window.__wt = { get data() { return data; } }; // for tests
})();
