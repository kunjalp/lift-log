# Lift Log

A phone web app for tracking lifts set by set. No accounts, no AI, no server: data stays on the device.

## How suggestions work
Each set is compared with the same set last time.
- Hit the top of the rep range with at least 1 rep left: add one weight jump, restart at the bottom of the range.
- In range with reps left: add one rep. With 0 left: repeat.
- Below range with 0 left: drop one jump.
- Warm-up sets repeat unchanged.
- 14+ days since that exercise: about 10% lighter. 42+ days: about 20% lighter.

## Deploy
Import the repository into Vercel with framework preset "Other" and no build command.
On iPhone: open the site in Safari, Share, Add to Home Screen. Do this **before** logging anything.

## Test
`npm test`

## Layout
`logic.js` holds the rules, `screens.js` the markup, `app.js` the actions, `db.js` the storage.
