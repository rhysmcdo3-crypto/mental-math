// Automated realism test: generates 10,000 problems for every type and level and
// confirms each one passes all five checks. Also checks the scoring rules.
// Run with: node test/realism.test.js
'use strict';
const path = require('path');
const MM = require(path.join(__dirname, '..', 'js', 'problems.js'));

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N = Number(process.env.N || 10000);
let failures = 0;
const rows = [];

for (const T of MM.TYPES) {
  for (const level of MM.LEVELS) {
    const rng = mulberry32(12345 + level.length * 7919 + T.id.length * 104729);
    // Count how often the raw generator gets thrown away and remade.
    let raw = 0, rejected = 0;
    const counting = () => rng();
    let bad = 0;
    const answers = new Set();
    for (let i = 0; i < N; i++) {
      const step = 1 + (i % 5);
      let p;
      try {
        p = MM.generate(T.id, level, step, counting);
      } catch (e) {
        bad++; if (bad <= 3) console.error(`FAIL ${T.id}/${level}: ${e.message}`);
        continue;
      }
      const f = MM.validate(p);
      if (f.length) { bad++; if (bad <= 3) console.error(`FAIL ${T.id}/${level}: ${p.text} -> ${f.join('; ')}`); }
      if (!p.text || !MM.unitLabel(p.unit)) { bad++; console.error(`FAIL ${T.id}/${level}: missing text or unit`); }
      answers.add(p.text);
    }
    // Rejection rate, measured separately on the raw generator.
    for (let i = 0; i < 2000; i++) {
      const q = T.gen(level, 1 + (i % 5), rng);
      raw++;
      if (!q) { rejected++; continue; }
      q.type = T.id; q.estimate = !!T.estimate; q.exact = !!T.exact;
      if (MM.validate(q).length) rejected++;
    }
    failures += bad;
    rows.push([T.id, level, N - bad, bad, (100 * rejected / raw).toFixed(1) + '%', answers.size]);
  }
}

console.log('type      level   passed  failed  remade  distinct');
for (const r of rows) console.log(r[0].padEnd(9), r[1].padEnd(7), String(r[2]).padStart(6), String(r[3]).padStart(7), r[4].padStart(7), String(r[5]).padStart(9));

// ---------- Scoring rules from the spec
function check(name, cond) { if (!cond) { failures++; console.error('FAIL scoring: ' + name); } }
const P = (answer, unit, extra) => Object.assign({ answer, unit, estimate: false, exact: false }, extra || {});
check('within 0.5% is Bullseye', MM.score(100.4, P(100, '$M'), 'standard').band === 'bullseye');
check('within 2% is Close', MM.score(101.9, P(100, '$M'), 'standard').band === 'close');
check('beyond 2% is Off', MM.score(102.5, P(100, '$M'), 'standard').band === 'off');
check('9.98 vs 10.02 is Bullseye', MM.score(9.98, P(10.02, '$M'), 'standard').band === 'bullseye');
check('Loose doubles bands', MM.score(103.5, P(100, '$M'), 'loose').band === 'close');
check('Tight halves bands', MM.score(100.4, P(100, '$M'), 'tight').band === 'close');
check('Estimates get double', MM.score(103.5, P(100, '$M', { estimate: true }), 'standard').band === 'close');
check('% floor: 0.1 pts is Close', MM.score(1.9, P(1.83, '%'), 'standard').band === 'close');
check('% floor: 0.02 pts is Bullseye', MM.score(1.85, P(1.83, '%'), 'standard').band === 'bullseye');
check('bps floor: 1 bp is Close', MM.score(46, P(47, 'bps'), 'standard').band === 'close');
check('Rule of 72 at 8% is Bullseye', MM.score(9, P(Math.log(2) / Math.log(1.08), 'years', { estimate: true }), 'standard').band === 'bullseye');
check('Skip is Off', MM.score(null, P(5, '%'), 'standard').band === 'off');
check('Warm-up needs exact', MM.score(390, P(391, '', { exact: true }), 'standard').band === 'off');
check('Points 2/1/0', MM.score(100, P(100, '$M'), 'standard').points === 2);

if (failures) { console.error(`\n${failures} failures`); process.exit(1); }
console.log(`\nAll ${MM.TYPES.length} types x 3 levels x ${N} problems passed all five checks. Scoring rules pass.`);
