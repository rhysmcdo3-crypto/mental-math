/* Five-Day Hypertrophy plan, version 1.3 (December 11, 2026).
   Prescriptions only: sets and rep ranges are targets, not records. */
(function () {
  'use strict';
  // kind: 'std' = load x reps, 'uni' = per-side load and reps, 'assist' = pull-up assistance (less is harder)
  // db: dumbbell exercise, so load defaults to "per hand"
  const C = [120, 180], I = [60, 120]; // Friday guidance: compound 2-3 min, isolation 60-120 s
  const EX = {
    pullup: { name: 'Assisted pull-ups, palms out', kind: 'assist', sets: 3, reps: [6, 10], rest: C, rir: '1–2',
      cue: 'Controlled movement; gradually use less assistance as you get stronger.' },
    row: { name: 'Seated cable rows', kind: 'std', sets: 3, reps: [8, 12], rest: C, rir: '1–2',
      cue: 'Stable torso; avoid leaning or jerking to finish reps.' },
    sapd: { name: 'Straight-arm cable pulldowns', kind: 'std', sets: 3, reps: [10, 15], rest: I, rir: '1–2',
      cue: 'Isolate lats without relying on biceps or body swing.' },
    rearfly: { name: 'Chest-supported back/reverse flys', kind: 'std', db: true, sets: 3, reps: [12, 20], rest: I, rir: '1–2',
      cue: 'Rear delts and mid-back; keep chest supported.' },
    yraise: { name: 'Incline Y-raises', kind: 'std', db: true, sets: 2, reps: [12, 20], rest: I, rir: '1–2', optional: true,
      cue: 'Light weights. Lower traps and shoulder-blade upward rotation. 2–3 sets if recovery permits.' },
    bench: { name: 'Bench press', kind: 'std', sets: 3, reps: [6, 10], rest: C, rir: '1–2',
      cue: 'Comfortable, controlled setup; do not force a large low-back arch. No grinding reps; do not fail free-weight presses.' },
    incdb: { name: 'Incline dumbbell press', kind: 'std', db: true, sets: 3, reps: [8, 12], rest: C, rir: '1–2',
      cue: 'Low incline, about 15–30°, to emphasize upper chest.' },
    dbfly: { name: 'Dumbbell flys', kind: 'std', db: true, sets: 3, reps: [10, 15], rest: I, rir: '1–2',
      cue: 'Controlled range; do not overstretch shoulders.' },
    chestopt: { name: 'Machine chest press or push-ups', kind: 'std', sets: 2, reps: [8, 15], rest: I, rir: '1–2', optional: true,
      cue: 'Extra pressing volume, 2–3 sets, only if comfortable.' },
    splitsq: { name: 'Supported stationary split squat', kind: 'uni', sets: 3, introSets: 2, reps: [10, 15], rest: [90, 120], rir: '3+',
      cue: 'Hold a rack or rail. Staggered stance, pelvis square, front foot flat. Descend under control (2–3 s) without forcing depth.' },
    revlunge: { name: 'Reverse lunge (supported if needed)', kind: 'uni', sets: 3, introSets: 2, reps: [10, 12], rest: [90, 120], rir: '3+',
      cue: 'Step back a comfortable distance and lower smoothly. Avoid twisting, low-back arching or an unstable landing.' },
    stepup: { name: 'Low-platform step-up', kind: 'uni', sets: 2, introSets: 2, reps: [10, 12], rest: [90, 120], rir: '3+',
      cue: 'Whole lead foot on a low, stable step. Rise with the lead leg; avoid pushing off the trailing leg. Lower slowly.' },
    legcurl: { name: 'Leg curl machine (seated or lying)', kind: 'std', sets: 3, reps: [10, 15], rest: [90, 120], rir: '1–2',
      cue: 'Seated or lying according to symptom tolerance; keep hips and pelvis stable.' },
    adductor: { name: 'Hip adductor machine', kind: 'std', sets: 2, reps: [12, 15], rest: [60, 90], rir: '1–2',
      cue: 'Bring thighs inward without jerking or forcing an extreme range.' },
    calf: { name: 'Seated calf raise', kind: 'std', sets: 2, reps: [15, 20], rest: [60, 90], rir: '1–2',
      cue: 'Comfortable setup and controlled ankle movement.' },
    latraise: { name: 'Machine lateral raise', kind: 'std', sets: 3, reps: [12, 20], rest: [75, 120], rir: '1–3',
      cue: 'Ribs over pelvis, torso still. Raise roughly toward shoulder level; no rocking or leaning back.' },
    revpec: { name: 'Reverse pec deck', kind: 'std', sets: 3, reps: [12, 20], rest: [75, 120], rir: '1–3',
      cue: 'Chest against the support; move the upper arms outward without twisting or yanking.' },
    shpress: { name: 'Back-supported shoulder-press machine', kind: 'std', sets: 2, reps: [8, 12], rest: [110, 130], rir: '2–3', optional: true,
      cue: 'Only if the backrest is comfortable and you can press without a forced lumbar arch or leg drive. Keep at 2 sets.' },

    // Not scheduled: swaps, alternatives and the machine fallback. Add from "Add exercise".
    dblat: { name: 'Seated back-supported DB lateral raise', kind: 'std', db: true, sets: 3, reps: [12, 20], rest: [75, 120], rir: '1–3', alt: true,
      cue: 'Swap for the lateral-raise machine.' },
    rdraise: { name: 'Chest-supported rear-delt raise', kind: 'std', db: true, sets: 3, reps: [12, 20], rest: [75, 120], rir: '1–3', alt: true,
      cue: 'Swap for reverse pec deck if getting into position is tolerable.' },
    bulgarian: { name: 'Bulgarian split squat', kind: 'uni', sets: 2, reps: [10, 12], rest: [90, 120], rir: '3+', alt: true,
      cue: 'Only after conventional split squats are comfortable. Low rear-foot elevation and support. Replaces a unilateral movement.' },
    ffess: { name: 'Front-foot-elevated split squat', kind: 'uni', sets: 2, reps: [10, 12], rest: [90, 120], rir: '3+', alt: true,
      cue: 'Small elevation, only after ordinary split squats are tolerated. Replaces a unilateral movement.' },
    latlunge: { name: 'Lateral lunge', kind: 'uni', sets: 2, reps: [10, 12], rest: [90, 120], rir: '3+', alt: true,
      cue: 'Later option; support and shallow depth at first. Replaces a unilateral movement.' },
    legext: { name: 'Leg extension (fallback)', kind: 'std', sets: 3, reps: [10, 15], rest: [90, 120], rir: '1–2', alt: true,
      cue: 'Machine fallback if unilateral work is not tolerated.' },
    kickback: { name: 'Single-leg glute kickback (fallback)', kind: 'uni', sets: 3, reps: [10, 15], rest: [60, 90], rir: '1–2', alt: true,
      cue: 'Machine fallback. Keep pelvis stable; avoid lumbar hyperextension or rocking.' },
    abductor: { name: 'Hip abductor (fallback)', kind: 'std', sets: 2, reps: [12, 20], rest: [60, 90], rir: '1–2', alt: true,
      cue: 'Machine fallback.' },
    latextra: { name: 'Extra lateral raises (2nd exposure)', kind: 'std', sets: 2, reps: [12, 20], rest: [75, 120], rir: '1–3', alt: true,
      cue: 'At least ~48 hours after Thursday. Not on Friday.' },
  };

  const DAYS = [
    { id: 'mon', dow: 1, name: 'Monday', title: 'Back A', emphasis: 'Lats, mid-back, rear delts',
      goal: 'Primary back day. Choose supported or seated setups that do not aggravate your lumbar spine.',
      warmup: 'Easy movement and gradual introductory sets as needed.',
      ex: ['pullup', 'row', 'sapd', 'rearfly', 'yraise'] },
    { id: 'tue', dow: 2, name: 'Tuesday', title: 'Chest A', emphasis: 'Main chest stimulus',
      goal: 'Main chest hypertrophy day.',
      warmup: 'Easy movement and gradual introductory sets as needed.',
      ex: ['bench', 'incdb', 'dbfly', 'chestopt'] },
    { id: 'wed', dow: 3, name: 'Wednesday', title: 'Lower body', emphasis: 'Unilateral legs, hamstrings, adductors, calves',
      goal: 'Supported, symptom-tolerated unilateral work. About 3 RIR on unilateral moves, 2–3 s descent, no failure.',
      warmup: 'Walk 3–5 min, hip-flexor and ankle mobility if tolerated, then 1–2 easy bodyweight sets of supported split squats.',
      ex: ['splitsq', 'revlunge', 'stepup', 'legcurl', 'adductor', 'calf'] },
    { id: 'thu', dow: 4, name: 'Thursday', title: 'Shoulders', emphasis: 'Lateral and rear delts',
      goal: 'Lateral deltoid growth for shoulder width, without unnecessary lumbar bracing.',
      warmup: 'Walk 3–5 min, 10–15 gentle unloaded shoulder raises, then 1–2 light warm-up sets.',
      ex: ['latraise', 'revpec', 'shpress'] },
    { id: 'fri', dow: 5, name: 'Friday', title: 'Upper B: Chest + Back', emphasis: 'Second chest/back exposure',
      goal: 'Full-volume second exposure. If you can\'t finish within 60 min without rushing, cut flys and/or pulldowns to 2 sets.',
      warmup: 'Easy movement and gradual introductory sets as needed.',
      ex: ['bench', 'incdb', 'dbfly', 'pullup', 'row', 'sapd'] },
  ];

  const PRECAUTION = 'Stop or modify any exercise that causes or increases radiating leg pain, tingling, numbness or weakness. ' +
    'Persistent or changing neurological symptoms merit clinical assessment. New bowel/bladder dysfunction or numbness around ' +
    'the saddle/groin area needs emergency evaluation.';

  window.PLAN = { VERSION: '1.3', EX, DAYS, PRECAUTION };
})();
