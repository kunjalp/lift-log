# Rung

A phone web app for tracking lifts set by set. No accounts, no AI, no server: data stays on the device.

## How suggestions work
Each set is compared with the same set last time.
- Hit the top of the rep range with at least 1 rep left: add one weight jump, restart at the bottom of the range.
- In range with reps left: add one rep. With 0 left: repeat.
- Below range with 0 left: drop one jump.
- Three or more reps outside the range, as after changing goal or focus: estimate a weight that fits, two reps spare, rounded down.
- Warm-up sets repeat unchanged.
- The same set at its limit three times in a row: drop about 10%, then build back up.
- 14+ days since that exercise: about 10% lighter. 42+ days: about 20% lighter.

## For other people
Each person picks a goal (sets reps and rest), can give single muscle groups their own focus (Grow, Get strong, Maintain), and builds workouts from the exercise list. No height or weight is asked for, because nothing would use it. People can add their own exercises from the picker. Everything stays on their phone.
When releasing, bump `VERSION` in `screens.js` and `CACHE` in `sw.js` together; a test checks they match.

## Deploy
Import the repository into Vercel with framework preset "Other" and no build command.
On iPhone: open the site in Safari, Share, Add to Home Screen. Do this **before** logging anything.

## iPhone app
Capacitor wraps the same files. They are copied into the app, so it opens with no signal, and a change reaches the app only with a new build. `native.js` holds the few differences.
Codemagic builds it from `codemagic.yaml` and uploads to TestFlight. Data in the app is separate from the website: move it with Save a backup and Restore a backup.
`npm run app` refreshes `ios/` after changing Capacitor packages.

## Test
`npm test`

## Layout
`logic.js` holds the rules, `catalog.js` the exercise list and goals, `screens.js` the markup, `app.js` the actions, `db.js` the storage.

`sheet.js` is the bottom sheet, `chart.js` the progress graph, `reorder.js` dragging rows.

## The plant
`plant.js` draws it, `grow` in `logic.js` decides it from the saved sessions, so nothing extra is stored. One leaf per finished workout (gym or home), a rung every 4, 40 to the top, then a new plant. At most one flower per rung, for a new best. It grows only from workouts, never from opening the app, and it never wilts.

## Progress graph
One lift at a time. Each point is the best working set of a day as an estimated one-rep max (Epley: weight × (1 + reps / 30)). Warm-ups are left out. Bodyweight lifts show best reps instead.

## UI rules
Taken from Sammy's Palate (`ucsc_dining_tracker`, see its CLAUDE.md), with different colors.
- Always dark. Colors come from the tokens at the top of `styles.css`, never hex in a rule.
- Plain rows on the page, split by hairlines. No cards, no boxes inside boxes.
- Olive marks the main action, the selected state and finished sets. Clay means a weight goes up today.
- Radii: controls 0.5rem, the set field 0.875rem, sheet buttons 0.75rem, sheets and toasts 1rem. Fully round only for the tab bar, dots, set checks and the sheet handle.
- Plus Jakarta Sans everywhere. The serif is only for big numbers: the rest timer and the progress reading.
- Sizes in rem so the Text size setting scales them. Inputs never go under 16px. Tap targets are at least 44px.
- Deletes use "Tap again to delete" or an undo toast. Empty screens are one muted line.
- Respect Reduce Motion, Reduce Transparency and Increase Contrast.

Fonts are under the SIL Open Font License (see `fonts/`).
