# Mental Math for Finance

An offline practice app for the math that comes up in finance work: big-figure arithmetic, percentages and basis points, multiples, growth rates and compounding, plus 16 finance concept types (IRR/MOIC, present value, leverage, coverage, dilution and more).

- Typed answers on a number pad, scored by percent error: **Bullseye** within 0.5%, **Close** within 2%, **Off** beyond that.
- Practice (20 problems, your pace) and 60-second sprints.
- Adaptive difficulty within your chosen level, missed problems come back, and a "weak spots" session.
- 24 mental math shortcuts, shown every 8 problems in Practice and after each sprint.
- Progress, mastery per type, charts, streaks and a weekly summary, all stored on the phone. Export and import a backup in Settings.
- Works fully offline after the first visit. On Android, open the site in Chrome and choose **Add to Home screen** / **Install app**.

## Files

| Path | What it is |
|---|---|
| `index.html` | The page |
| `js/problems.js` | Problem generators, realism checks and scoring |
| `js/tips.js` | The 24 shortcuts |
| `js/app.js` | Screens, sessions, adaptivity, progress and storage |
| `sw.js` | Service worker that caches the app for offline use |
| `test/realism.test.js` | Generates 10,000 problems per type and level and checks all five realism rules, plus the scoring rules |

## Test

```
node test/realism.test.js
```

## Updating

After changing any file, bump `VERSION` in `sw.js` (and `APP_VERSION` in `index.html`) so installed phones pick up the new version.

## Workout tracker (`/workout`)

A separate installable app for the five-day hypertrophy plan (v1.3), served at `/mental-math/workout/`. It logs warm-up and working sets (load, reps, RIR; per-hand dumbbell loads, pull-up assistance, per-leg reps and loads for unilateral moves), back/leg symptoms during training and over the next 24 hours, and keeps session history with per-exercise charts and double-progression hints. Data stays in the phone's browser storage; export a JSON backup or a CSV in Settings.

The plan lives in `workout/js/plan.js`. After changing any file in `workout/`, bump `VERSION` in `workout/sw.js` and `APP_VERSION` in `workout/index.html`. Each service worker only clears its own caches (`mm-` and `wt-` prefixes).
