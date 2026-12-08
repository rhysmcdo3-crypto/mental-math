/* Problem engine: generators for all problem types, realism checks and scoring.
   Runs in the browser (as window.MM) and in Node (for the automated test). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MM = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LEVELS = ['easy', 'medium', 'hard'];
  const LEVEL_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

  // ---------- Number helpers
  const fix = (x) => Math.round(x * 1e9) / 1e9;
  const rnd = (r, a, b) => a + (b - a) * r();
  const rint = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  function grid(r, lo, hi, step) {
    const a = Math.ceil(lo / step - 1e-9), b = Math.floor(hi / step + 1e-9);
    if (a > b) return null;
    return fix(rint(r, a, b) * step);
  }
  const trimNum = (v) => String(Number(Number(v).toFixed(6)));

  // Display formats. Every shown input must parse back to the exact value used.
  function fd(v) { // dollars as $K or $M
    return v >= 1e6 ? '$' + trimNum(v / 1e6) + 'M' : '$' + trimNum(v / 1e3) + 'K';
  }
  const fp = (v) => trimNum(v) + '%';
  const fx = (v) => trimNum(v) + 'x';
  const fbps = (v) => trimNum(v) + ' bps';
  const fps = (v) => '$' + (Number.isInteger(v) ? String(v) : Number(v).toFixed(2)); // share price
  const fyrs = (n) => n + ' years';

  function parseShown(s) {
    let m;
    if ((m = /^\$(-?[\d.]+)([KM])$/.exec(s))) return fix(parseFloat(m[1]) * (m[2] === 'M' ? 1e6 : 1e3));
    if ((m = /^\$(-?[\d.]+)$/.exec(s))) return parseFloat(m[1]);
    if ((m = /^(-?[\d.]+)(%|x| bps| years)$/.exec(s))) return parseFloat(m[1]);
    if ((m = /^(-?[\d.]+)$/.exec(s))) return parseFloat(m[1]);
    return NaN;
  }

  // ---------- Level-aware draws. `s` is the adaptive step, 1 (smallest, roundest) to 5 (full range).
  const DL = {
    easy: { lo: 1e5, hi: 9.9e6, d: 2 },
    medium: { lo: 1e5, hi: 99e6, d: 3 },
    hard: { lo: 1e5, hi: 999e6, d: 4 },
  };
  function rdD(L, x, nice) { // round dollars to the level's digit count
    const d = DL[L].d;
    if (!(x > 0)) return x;
    if (nice && d > 2) {
      const st = Math.pow(10, Math.floor(Math.log10(x)) - d + 1) * 5;
      return fix(Math.round(x / st) * st);
    }
    return Number(x.toPrecision(d));
  }
  function D(L, s, r, o) {
    o = o || {};
    const c = DL[L];
    const lo = Math.max(c.lo, o.min || 0);
    const top = Math.min(c.hi, o.max || Infinity);
    if (lo > top) return null;
    const frac = 0.45 + 0.55 * s / 5;
    let hi = Math.exp(Math.log(c.lo) + (Math.log(top) - Math.log(c.lo)) * frac);
    if (hi < lo * 1.2) hi = top;
    return rdD(L, Math.exp(rnd(r, Math.log(lo), Math.log(hi))), s <= 2);
  }
  // Percentages: Easy from a short list, Medium whole numbers, Hard two decimals (0.05 steps).
  function P(L, s, r, lo, hi, easyList) {
    if (L === 'easy') {
      let c = (easyList || [5, 10, 20, 25, 50]).filter((v) => v >= lo && v <= hi);
      if (!c.length) { const v = grid(r, lo, hi, 1); return v; }
      return pick(r, c);
    }
    if (L === 'medium') {
      if (s <= 2) { const v = grid(r, lo, hi, 5); if (v != null) return v; }
      return grid(r, Math.max(lo, 1), hi, 1);
    }
    if (s <= 2) { const v = grid(r, lo, hi, 0.25); if (v != null) return v; }
    return grid(r, lo, hi, 0.05);
  }
  // Valuation multiples per the level table: Easy whole 2x-10x, Medium halves 4.5x-15x, Hard tenths 3x-25x.
  function MUL(L, s, r, lo, hi) {
    if (L === 'easy') return grid(r, Math.max(2, lo), Math.min(10, hi), 1);
    if (L === 'medium') return grid(r, Math.max(4.5, lo), Math.min(15, hi), s <= 2 ? 1 : 0.5);
    return grid(r, Math.max(3, lo), Math.min(25, hi), s <= 2 ? 0.5 : 0.1);
  }
  // Generic graded value: whole / halves / tenths.
  function G(L, s, r, lo, hi) {
    const st = { easy: 1, medium: s <= 2 ? 1 : 0.5, hard: s <= 2 ? 0.5 : 0.1 }[L];
    return grid(r, lo, hi, st);
  }
  function BPS(L, s, r, lo, hi) {
    if (L === 'medium') return pick(r, [25, 50, 75, 100, 150, 200].filter((v) => v >= lo && v <= hi));
    return grid(r, lo, hi, s <= 2 ? 25 : 1);
  }
  const Y = (L, r) => (L === 'easy' ? 2 : L === 'medium' ? rint(r, 2, 5) : rint(r, 2, 10));
  const holdY = (L, r) => (L === 'easy' ? pick(r, [3, 5]) : L === 'medium' ? rint(r, 2, 7) : rint(r, 2, 10));
  function signedGrowth(L, s, r) {
    const neg = r() < 0.3;
    const mag = neg ? P(L, s, r, 1, 30, [5, 10, 20, 25]) : P(L, s, r, 1, 50);
    return mag == null ? null : neg ? -mag : mag;
  }
  function dollarAns(v) {
    return Math.abs(v) >= 1e6 ? { answer: v / 1e6, unit: '$M' } : { answer: v / 1e3, unit: '$K' };
  }
  const I = (kind, value, shown) => ({ kind, value, shown });
  const clean = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b));

  // ---------- Problem types
  const TYPES = [
    // Core
    { id: 'addsub', name: 'Add and subtract', area: 'Core', gen(L, s, r) {
      let a = D(L, s, r);
      let b = L === 'hard' && r() < 0.5 ? D(L, s, r, { max: 999e3 }) : D(L, s, r);
      if (a == null || b == null) return null;
      const sub = r() < 0.5;
      if (sub && a < b) [a, b] = [b, a];
      return { text: `${fd(a)} ${sub ? '−' : '+'} ${fd(b)}`, ...dollarAns(sub ? a - b : a + b),
        inputs: [I('dollars', a, fd(a)), I('dollars', b, fd(b))],
        extra: { closeSub: sub && (a - b) / a < 0.05 } };
    } },
    { id: 'pctof', name: 'Percent of', area: 'Core', gen(L, s, r) {
      const p = P(L, s, r, L === 'hard' ? 0.05 : 1, L === 'hard' ? 99.95 : 99), d = D(L, s, r);
      if (p == null) return null;
      return { text: `${fp(p)} of ${fd(d)}`, ...dollarAns((p / 100) * d),
        inputs: [I('pct', p, fp(p)), I('dollars', d, fd(d))] };
    } },
    { id: 'bps', name: 'Basis points', area: 'Core', gen(L, s, r) {
      if (L === 'easy') {
        const x = grid(r, 0.05, 5, s <= 2 ? 0.25 : 0.05);
        return { text: `${fp(x)} in bps`, answer: fix(x * 100), unit: 'bps', inputs: [I('pct', x, fp(x))] };
      }
      if (r() < 0.6) {
        const b = BPS(L, s, r, 1, 500), d = D(L, s, r, { min: 1e6 });
        if (d == null) return null;
        return { text: `${fbps(b)} of ${fd(d)}`, ...dollarAns((b / 1e4) * d),
          inputs: [I('bps', b, fbps(b)), I('dollars', d, fd(d))] };
      }
      const b = BPS(L, s, r, 5, 300), r1 = grid(r, 1, 12, L === 'medium' ? 0.25 : 0.05);
      const r2 = fix(r1 + b / 100);
      return { text: `${fp(r1)} to ${fp(r2)} is how many bps?`, answer: b, unit: 'bps',
        inputs: [I('rate', r1, fp(r1)), I('rate', r2, fp(r2))] };
    } },
    { id: 'growth', name: 'Growth rate (% change)', area: 'Core', gen(L, s, r) {
      const g = signedGrowth(L, s, r), S = D(L, s, r);
      if (g == null) return null;
      const E = rdD(L, S * (1 + g / 100), false);
      const ans = (E / S - 1) * 100;
      if (L === 'easy' && !clean(ans, g)) return null;
      return { text: `${fd(S)} to ${fd(E)}: % change?`, answer: ans, unit: '%',
        inputs: [I('dollars', S, fd(S)), I('dollars', E, fd(E))],
        derived: [I('growth', ans)], extra: { same: S === E } };
    } },
    { id: 'apply', name: 'Apply growth or decline', area: 'Core', gen(L, s, r) {
      const g = signedGrowth(L, s, r), S = D(L, s, r);
      if (g == null) return null;
      const m = Math.abs(g);
      return { text: `${fd(S)} ${g > 0 ? 'up' : 'down'} ${fp(m)}: new value?`, ...dollarAns(S * (1 + g / 100)),
        inputs: [I('dollars', S, fd(S)), I('pct', m, fp(m))], derived: [I('growth', g)] };
    } },
    { id: 'mult', name: 'Multiples', area: 'Core', gen(L, s, r) {
      const m = MUL(L, s, r, 3, 25), e = D(L, s, r);
      if (m == null) return null;
      return { text: `EBITDA ${fd(e)} at ${fx(m)}: enterprise value?`, ...dollarAns(m * e),
        inputs: [I('dollars', e, fd(e)), I('multiple', m, fx(m))] };
    } },
    { id: 'margin', name: 'Margins and ratios', area: 'Core', gen(L, s, r) {
      const m = P(L, s, r, 5, 45, [5, 10, 20, 25]), B = D(L, s, r, { min: 1e6 });
      if (m == null || B == null) return null;
      const A = rdD(L, (B * m) / 100, false);
      const ans = (A / B) * 100;
      if (L === 'easy' && !clean(ans, m)) return null;
      const text = r() < 0.5 ? `EBITDA ${fd(A)} on revenue ${fd(B)}: margin?` : `${fd(A)} as a % of ${fd(B)}?`;
      return { text, answer: ans, unit: '%', inputs: [I('dollars', A, fd(A)), I('dollars', B, fd(B))],
        derived: [I('margin', ans)] };
    } },
    { id: 'comp', name: 'Compounding', area: 'Core', estimate: true, gen(L, s, r) {
      const S = D(L, s, r), rate = P(L, s, r, 1, 15, [5, 10]), n = Y(L, r);
      const ratio = Math.pow(1 + rate / 100, n);
      return { text: `${fd(S)} growing ${fp(rate)} a year for ${fyrs(n)}: value?`, ...dollarAns(S * ratio),
        inputs: [I('dollars', S, fd(S)), I('rate', rate, fp(rate)), I('years', n, fyrs(n))], extra: { ratio } };
    } },
    { id: 'cagr', name: 'CAGR and doubling time', area: 'Core', estimate: true, gen(L, s, r) {
      if (L === 'easy' || r() < 0.3) {
        const rate = L === 'easy' ? pick(r, [2, 3, 4, 6, 8, 9, 12, 18, 24]) : P(L, s, r, 2, 25);
        if (rate == null) return null;
        return { text: `Years to double at ${fp(rate)} a year?`, answer: Math.log(2) / Math.log(1 + rate / 100),
          unit: 'years', inputs: [I('growth', rate, fp(rate))] };
      }
      const rate = P(L, s, r, 1, 30), n = Y(L, r), S = D(L, s, r);
      if (rate == null) return null;
      const E = rdD(L, S * Math.pow(1 + rate / 100, n), false);
      const ans = (Math.pow(E / S, 1 / n) - 1) * 100;
      return { text: `${fd(S)} to ${fd(E)} in ${fyrs(n)}: growth rate a year?`, answer: ans, unit: '%',
        inputs: [I('dollars', S, fd(S)), I('dollars', E, fd(E)), I('years', n, fyrs(n))],
        derived: [I('growth', ans)], extra: { ratio: E / S, same: E === S } };
    } },

    // Returns
    { id: 'moicirr', name: 'MOIC to IRR', area: 'Returns', estimate: true, gen(L, s, r) {
      const M = L === 'easy' ? pick(r, [1.5, 2, 2.5, 3, 4])
        : grid(r, 0.5, 5, L === 'medium' ? (s <= 2 ? 0.5 : 0.1) : (s <= 2 ? 0.25 : 0.05));
      const n = holdY(L, r);
      if (M === 1) return null;
      const ans = (Math.pow(M, 1 / n) - 1) * 100;
      return { text: `${fx(M)} over ${fyrs(n)}: IRR?`, answer: ans, unit: '%',
        inputs: [I('moic', M, fx(M)), I('years', n, fyrs(n))], derived: [I('growth', ans)] };
    } },
    { id: 'irrmoic', name: 'IRR to MOIC', area: 'Returns', estimate: true, gen(L, s, r) {
      const rate = P(L, s, r, 5, 35, [10, 15, 20, 25]), n = holdY(L, r);
      if (rate == null) return null;
      const ans = Math.pow(1 + rate / 100, n);
      return { text: `${fp(rate)} IRR for ${fyrs(n)}: MOIC?`, answer: ans, unit: 'x',
        inputs: [I('growth', rate, fp(rate)), I('years', n, fyrs(n))], derived: [I('moic', ans)], extra: { ratio: ans } };
    } },
    { id: 'pv', name: 'Present value', area: 'Returns', estimate: true, gen(L, s, r) {
      const F = D(L, s, r), rate = P(L, s, r, 1, 15, [5, 10]), n = Y(L, r);
      if (rate == null) return null;
      return { text: `${fd(F)} received in ${fyrs(n)}, discounted at ${fp(rate)}: present value?`,
        ...dollarAns(F / Math.pow(1 + rate / 100, n)),
        inputs: [I('dollars', F, fd(F)), I('rate', rate, fp(rate)), I('years', n, fyrs(n))] };
    } },
    { id: 'real', name: 'Real return', area: 'Returns', estimate: true, gen(L, s, r) {
      const nom = L === 'easy' ? pick(r, [5, 6, 8, 10, 12]) : P(L, s, r, 2, 15);
      const inf = L === 'easy' ? pick(r, [2, 3, 4]) : P(L, s, r, 1, 8);
      if (nom == null || inf == null || Math.abs(nom - inf) < 0.5) return null;
      const ans = ((1 + nom / 100) / (1 + inf / 100) - 1) * 100;
      return { text: `${fp(nom)} nominal return, ${fp(inf)} inflation: real return?`, answer: ans, unit: '%',
        inputs: [I('rate', nom, fp(nom)), I('inflation', inf, fp(inf))], derived: [I('growth', ans)] };
    } },
    { id: 'annual', name: 'Annualizing', area: 'Returns', estimate: true, gen(L, s, r) {
      const monthly = L !== 'easy' && r() < 0.4;
      let q, k;
      if (monthly) { q = L === 'medium' ? pick(r, [0.5, 1, 1.5, 2]) : grid(r, 0.25, 3, 0.05); k = 12; }
      else { q = L === 'easy' ? pick(r, [1, 2, 3, 4, 5]) : L === 'medium' ? rint(r, 1, 10) : grid(r, 0.5, 10, 0.05); k = 4; }
      const ans = (Math.pow(1 + q / 100, k) - 1) * 100;
      return { text: `${fp(q)} growth a ${monthly ? 'month' : 'quarter'}: annual rate?`, answer: ans, unit: '%',
        inputs: [I('periodRate', q, fp(q))], derived: [I('growth', ans)] };
    } },
    { id: 'payback', name: 'Payback period', area: 'Returns', gen(L, s, r) {
      const yrs = G(L, s, r, 2, 10), C = D(L, s, r, { max: DL[L].hi / 10 });
      if (C == null) return null;
      const inv = rdD(L, C * yrs, false);
      const ans = inv / C;
      if (L === 'easy' && !clean(ans, yrs)) return null;
      return { text: `${fd(inv)} invested, ${fd(C)} cash a year: payback?`, answer: ans, unit: 'years',
        inputs: [I('dollars', inv, fd(inv)), I('dollars', C, fd(C))], derived: [I('years', ans)] };
    } },

    // Valuation
    { id: 'ev', name: 'Enterprise value bridge', area: 'Valuation', gen(L, s, r) {
      const E = D(L, s, r, { min: 2e6 });
      if (E == null) return null;
      const debt = rdD(L, E * rnd(r, 0.1, 0.8), s <= 2), cash = rdD(L, E * rnd(r, 0.03, 0.3), s <= 2);
      return { text: `Equity ${fd(E)}, debt ${fd(debt)}, cash ${fd(cash)}: EV?`, ...dollarAns(E + debt - cash),
        inputs: [I('dollars', E, fd(E)), I('dollars', debt, fd(debt)), I('dollars', cash, fd(cash))],
        derived: [I('ratioDebt', debt / E), I('ratioCash', cash / E)] };
    } },
    { id: 'pe', name: 'P/E and earnings yield', area: 'Valuation', gen(L, s, r) {
      const eps = L === 'easy' ? rint(r, 1, 10) : L === 'medium' ? grid(r, 0.5, 10, s <= 2 ? 1 : 0.5) : grid(r, 0.5, 15, s <= 2 ? 0.25 : 0.01);
      const pe = MUL(L, s, r, 3, 25);
      if (pe == null) return null;
      const price = L === 'hard' ? fix(Math.round(eps * pe * 100) / 100) : fix(eps * pe);
      const yieldQ = L !== 'easy' && r() < 0.4;
      if (yieldQ) {
        const ans = (eps / price) * 100;
        return { text: `Price ${fps(price)}, EPS ${fps(eps)}: earnings yield?`, answer: ans, unit: '%',
          inputs: [I('sharePrice', price, fps(price)), I('eps', eps, fps(eps))], derived: [I('earningsYield', ans)] };
      }
      return { text: `Price ${fps(price)}, EPS ${fps(eps)}: P/E?`, answer: price / eps, unit: 'x',
        inputs: [I('sharePrice', price, fps(price)), I('eps', eps, fps(eps))], derived: [I('multiple', price / eps)] };
    } },

    // Credit
    { id: 'lev', name: 'Leverage', area: 'Credit', gen(L, s, r) {
      const lv = G(L, s, r, 1.5, 7), e = D(L, s, r, { max: DL[L].hi / 7 });
      if (lv == null || e == null) return null;
      const debt = rdD(L, e * lv, false);
      const ans = debt / e;
      if (L === 'easy' && !clean(ans, lv)) return null;
      return { text: `Debt ${fd(debt)}, EBITDA ${fd(e)}: leverage?`, answer: ans, unit: 'x',
        inputs: [I('dollars', debt, fd(debt)), I('dollars', e, fd(e))], derived: [I('leverage', ans)] };
    } },
    { id: 'cover', name: 'Interest coverage', area: 'Credit', gen(L, s, r) {
      const cov = G(L, s, r, 1.5, 12), e = D(L, s, r, { min: 1e6 });
      if (cov == null || e == null) return null;
      const int = rdD(L, e / cov, false);
      const ans = e / int;
      if (L === 'easy' && !clean(ans, cov)) return null;
      return { text: `EBITDA ${fd(e)}, interest ${fd(int)}: interest coverage?`, answer: ans, unit: 'x',
        inputs: [I('dollars', e, fd(e)), I('dollars', int, fd(int))], derived: [I('coverage', ans)] };
    } },

    // Rates
    { id: 'intcost', name: 'Interest cost', area: 'Rates', gen(L, s, r) {
      const loan = D(L, s, r, { min: 1e6 });
      if (loan == null) return null;
      if (L === 'easy') {
        const rate = pick(r, [4, 5, 6, 8, 10]);
        return { text: `${fd(loan)} loan at ${fp(rate)}: yearly interest?`, ...dollarAns((loan * rate) / 100),
          inputs: [I('dollars', loan, fd(loan)), I('rate', rate, fp(rate))] };
      }
      const sofr = grid(r, 2, 6, L === 'medium' ? 0.25 : 0.05);
      const sp = L === 'medium' ? pick(r, [50, 75, 100, 150, 200]) : grid(r, 50, 500, s <= 2 ? 25 : 5);
      const all = sofr + sp / 100;
      return { text: `${fd(loan)} loan at SOFR ${fp(sofr)} + ${fbps(sp)}: yearly interest?`, ...dollarAns((loan * all) / 100),
        inputs: [I('dollars', loan, fd(loan)), I('rate', sofr, fp(sofr)), I('spread', sp, fbps(sp))],
        derived: [I('rate', all)] };
    } },
    { id: 'blend', name: 'Blended rate', area: 'Rates', gen(L, s, r) {
      const A = D(L, s, r), B = rdD(L, A * Math.exp(rnd(r, Math.log(0.25), Math.log(4))), s <= 2);
      const list = [4, 5, 6, 8, 10];
      const r1 = P(L, s, r, 1, 15, list), r2 = P(L, s, r, 1, 15, list);
      if (r1 == null || r2 == null || r1 === r2) return null;
      return { text: `${fd(A)} at ${fp(r1)} and ${fd(B)} at ${fp(r2)}: blended rate?`, answer: (A * r1 + B * r2) / (A + B), unit: '%',
        inputs: [I('dollars', A, fd(A)), I('rate', r1, fp(r1)), I('dollars', B, fd(B)), I('rate', r2, fp(r2))],
        derived: [I('trancheRatio', B / A)] };
    } },
    { id: 'cy', name: 'Current yield', area: 'Rates', gen(L, s, r) {
      const c = L === 'easy' ? pick(r, [4, 5, 6, 8, 10]) : L === 'medium' ? grid(r, 2, 10, 0.5) : grid(r, 1, 12, 0.05);
      const price = L === 'easy' ? pick(r, [80, 90, 95, 105, 110]) : L === 'medium' ? rint(r, 80, 110) : grid(r, 80, 110, 0.25);
      if (price === 100) return null;
      return { text: `${fp(c)} coupon bond priced at ${trimNum(price)}: current yield?`, answer: (c / price) * 100, unit: '%',
        inputs: [I('rate', c, fp(c)), I('bondPrice', price, trimNum(price))] };
    } },
    { id: 'dur', name: 'Duration', area: 'Rates', gen(L, s, r) {
      const d = L === 'easy' ? rint(r, 2, 10) : G(L, s, r, 1, 15);
      const up = r() < 0.5;
      const dy = L === 'easy' ? pick(r, [0.5, 1, 2]) : BPS(L, s, r, 5, 300) / 100;
      const shown = L === 'easy' ? fp(dy) : fbps(fix(dy * 100));
      const ans = (up ? -1 : 1) * d * dy;
      return { text: `Duration ${trimNum(d)}, yields ${up ? 'up' : 'down'} ${shown}: price change?`, answer: ans, unit: '%',
        inputs: [I('duration', d, trimNum(d)), I(L === 'easy' ? 'pct' : 'bps', parseFloat(shown), shown)] };
    } },

    // Deals
    { id: 'dil', name: 'Dilution', area: 'Deals', gen(L, s, r) {
      const o = P(L, s, r, 1, 60, [5, 10, 20, 25, 50]), pre = D(L, s, r, { min: 2e6 });
      if (o == null || pre == null) return null;
      const raise = rdD(L, pre * rnd(r, 0.1, 0.5), s <= 2);
      const ans = (o * pre) / (pre + raise);
      return { text: `You own ${fp(o)}; company raises ${fd(raise)} at ${fd(pre)} pre-money: new stake?`, answer: ans, unit: '%',
        inputs: [I('stake', o, fp(o)), I('dollars', raise, fd(raise)), I('dollars', pre, fd(pre))],
        derived: [I('stake', ans), I('raiseShare', raise / pre)] };
    } },
    { id: 'gross', name: 'Gross-up', area: 'Deals', gen(L, s, r) {
      const t = P(L, s, r, 15, 40), Gv = D(L, s, r);
      if (t == null) return null;
      const N = rdD(L, Gv * (1 - t / 100), false);
      const ans = N / (1 - t / 100);
      if (L === 'easy' && !clean(ans, Gv)) return null;
      return { text: `${fd(N)} after ${fp(t)} tax: pre-tax amount?`, ...dollarAns(ans),
        inputs: [I('dollars', N, fd(N)), I('tax', t, fp(t))] };
    } },

    // Optional warm-up
    { id: 'warm', name: 'Plain arithmetic warm-up', area: 'Warm-up', exact: true, optional: true, gen(L, s, r) {
      const top = s <= 2 ? 49 : 99;
      const a = rint(r, 11, top), b = rint(r, 11, top);
      if (a % 10 === 0 || b % 10 === 0) return null;
      if (r() < 0.6) return { text: `${a} × ${b}`, answer: a * b, unit: '', inputs: [I('warm', a, String(a)), I('warm', b, String(b))] };
      return { text: `${a * b} ÷ ${a}`, answer: b, unit: '', inputs: [I('warmProduct', a * b, String(a * b)), I('warm', a, String(a))] };
    } },
  ];
  const TYPE = {};
  TYPES.forEach((t) => (TYPE[t.id] = t));
  const AREAS = ['Core', 'Returns', 'Valuation', 'Credit', 'Rates', 'Deals', 'Warm-up'];

  // ---------- Realism checks
  // Realistic input ranges (from the spec's table, plus a few extra kinds this app uses).
  const RANGES = {
    dollars: [1e5, 999e6], growth: [-30, 50], rate: [1, 15], spread: [50, 800], margin: [5, 45],
    multiple: [3, 25], leverage: [1, 7], moic: [0.5, 5], years: [2, 10], stake: [1, 60],
    bondPrice: [80, 110], duration: [1, 15], tax: [15, 40], pct: [0.05, 99.95], bps: [1, 500],
    inflation: [1, 8], coverage: [1.5, 12], sharePrice: [1, 400], eps: [0.5, 15], earningsYield: [4, 34],
    periodRate: [0.25, 10], ratioDebt: [0.1, 0.8], ratioCash: [0.02, 0.3], raiseShare: [0.05, 0.5], trancheRatio: [0.2, 5],
    warm: [11, 99], warmProduct: [121, 9801],
  };
  const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  const inRange = (v, R) => v >= R[0] - 1e-9 * Math.max(1, Math.abs(R[0])) && v <= R[1] + 1e-9 * Math.max(1, Math.abs(R[1]));

  // Returns a list of failures, each tagged with which of the five checks it broke.
  function validate(p) {
    const f = [];
    // 1. Realistic inputs
    for (const i of p.inputs) {
      const R = RANGES[i.kind];
      if (!R) f.push('inputs: unknown kind ' + i.kind);
      else if (!inRange(i.value, R)) f.push(`inputs: ${i.kind} ${i.value} outside ${R[0]} to ${R[1]}`);
    }
    // 2. One consistent story: figures implied by the inputs must also be realistic
    for (const d of p.derived || []) {
      const R = RANGES[d.kind];
      if (!R || !inRange(d.value, R)) f.push(`story: implied ${d.kind} ${d.value} unrealistic`);
    }
    // 3. Round, then recompute: what you see is exactly what the answer was computed from
    for (const i of p.inputs) {
      if (!near(parseShown(i.shown), i.value)) f.push(`rounding: shown ${i.shown} is not ${i.value}`);
      if (p.text.indexOf(i.shown) < 0) f.push(`rounding: ${i.shown} missing from question`);
    }
    // 4. Sensible answers
    const a = p.answer, u = p.unit;
    if (!Number.isFinite(a)) f.push('answer: not a number');
    if (u === '$M' || u === '$K') { if (!(a * (u === '$M' ? 1e6 : 1e3) >= 1e4)) f.push('answer: under $10K'); }
    else if (u === '%') { if (a < -60 || a > 200) f.push('answer: rate outside -60% to 200%'); }
    else if (u === 'x') { if (!(a > 0 && a < 30)) f.push('answer: multiple not under 30x'); }
    else if (u === 'bps') { if (!(a >= 1 && a <= 1000)) f.push('answer: bps out of range'); }
    else if (u === 'years') { if (!(a > 0 && a <= 40)) f.push('answer: years out of range'); }
    if (p.extra && p.extra.ratio !== undefined && p.extra.ratio > 6) f.push('answer: compounded value above 6x start');
    // 5. No degenerate problems
    if (near(a, 0)) f.push('degenerate: zero answer');
    for (const i of p.inputs) if (i.value === 0) f.push('degenerate: zero input');
    if (p.extra && p.extra.same) f.push('degenerate: identical start and end');
    if (p.extra && p.extra.closeSub) f.push('degenerate: subtraction within 5%');
    const aCmp = u === '$M' ? a * 1e6 : u === '$K' ? a * 1e3 : a;
    for (const i of p.inputs) if (near(i.value, aCmp)) f.push('degenerate: answer equals an input');
    return f;
  }

  function generate(typeId, level, step, rng) {
    const T = TYPE[typeId];
    rng = rng || Math.random;
    step = step || 5;
    for (let i = 0; i < 1000; i++) {
      const p = T.gen(level, step, rng);
      if (!p) continue;
      p.type = typeId; p.level = level; p.step = step;
      p.estimate = !!T.estimate; p.exact = !!T.exact;
      if (validate(p).length === 0) return p;
    }
    throw new Error(`Could not generate a valid ${typeId} problem at ${level}`);
  }

  // ---------- Scoring
  const TOL = { loose: 2, standard: 1, tight: 0.5 };
  function score(user, p, tol) {
    if (user === null || user === undefined || Number.isNaN(user)) return { band: 'off', points: 0, err: null, signed: null, skipped: true };
    const a = p.answer;
    const signed = (user - a) / Math.abs(a), err = Math.abs(signed);
    if (p.exact) {
      const ok = near(user, a);
      return { band: ok ? 'bullseye' : 'off', points: ok ? 2 : 0, err, signed };
    }
    const m = (TOL[tol] || 1) * (p.estimate ? 2 : 1);
    const B = 0.005 * m, C = 0.02 * m;
    let band = err <= B + 1e-12 ? 'bullseye' : err <= C + 1e-12 ? 'close' : 'off';
    const diff = Math.abs(user - a);
    if (p.unit === '%') {
      if (diff <= 0.02 + 1e-9) band = 'bullseye';
      else if (diff <= 0.1 + 1e-9 && band === 'off') band = 'close';
    }
    if (p.unit === 'bps' && diff <= 1 + 1e-9 && band === 'off') band = 'close';
    return { band, points: band === 'bullseye' ? 2 : band === 'close' ? 1 : 0, err, signed };
  }

  function fmtAns(x) {
    if (!Number.isFinite(x)) return '—';
    let v = Number(x.toPrecision(6));
    v = Math.abs(v) >= 1000 ? Number(v.toFixed(1)) : Number(v.toFixed(3));
    const neg = v < 0;
    const [ip, dp] = String(Math.abs(v)).split('.');
    const withCommas = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '−' : '') + withCommas + (dp ? '.' + dp : '');
  }

  function unitLabel(u) {
    return { '$M': 'in $M', '$K': 'in $K', '%': 'in %', bps: 'in bps', x: 'as a multiple (x)', years: 'in years', '': 'exact answer' }[u];
  }

  const TARGET_SEC = { easy: 5, medium: 10, hard: 20 };
  function targetMs(level, typeId) { return TARGET_SEC[level] * 1000 * (TYPE[typeId].estimate ? 2 : 1); }

  return { LEVELS, LEVEL_NAMES, TYPES, TYPE, AREAS, RANGES, generate, validate, score, fmtAns, unitLabel, targetMs, parseShown, fd };
});
