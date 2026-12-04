# Hive Football League handover

## Running match day

The public app shows fixtures, standings, teams, live scores and the knockout bracket. Sign in at `/admin`, open **Queue**, select a match and save its live score. Use **Mark full time** when play ends. Completed scores can be corrected under **Results**. [Live app](https://thehiveapp.vercel.app/) · [Admin](https://thehiveapp.vercel.app/admin)

Each of the seven teams plays two league matches. A win earns three points and a draw earns one. The table breaks ties by goal difference and then goals scored. Once all seven matches finish, confirm the top-four semi-final pairings in the queue. The organiser decides any unresolved tie at the qualification cutoff. A tied knockout score requires a shootout tally.

The organiser confirmed that Maverick FC and Coin FC were declared joint champions and shared the prize. To record that decision, open **Queue → Record final outcome**, choose **Joint champions · Prize shared**, then **Confirm joint champions**. Once saved, `f1` holds the finalist IDs, `status: "joint-champions"` and `prizeShared: true`. The app shows both champions and omits the score and individual payouts. A correction that changes a finalist clears the declaration.

Point deductions are managed under **Standings**. The seven-minute match clock is local to the admin browser. Changes to shared scores reach other devices on their next refresh.

## Score-save incident · 4 December 2026

At 21:27 UTC the production state endpoint returned HTTP 200 with six completed league matches and one live match. That confirmed the December scores were readable. The old application returned the same generic error for several different failures. The underlying error from the reported production write was unavailable.

The updated API takes the storage version from Blob metadata before reading the scores. It retries a conflicting score save once, rechecks the previous score and teams, and preserves changes made to other matches. Resending an already-saved score succeeds without writing again. A competing edit to the same score prompts the operator to reopen the match.

| What the operator sees | What to do |
| --- | --- |
| HTTP 409, score changed | Reopen the match, compare the latest score and apply the intended correction. |
| HTTP 429, storage busy | Wait before saving again. The API forwards the provider’s retry interval when supplied. |
| HTTP 503, storage access denied, missing or suspended | Check the connected private Blob store, its status and the Production environment’s read-write token. Redeploy after changing environment variables. |
| HTTP 500 or a persistent 503 | In Vercel Runtime Logs, filter by the failing function and request time. Record its status and error code. Inspect the active JSON if the code is `results_format`. |

Use the read-only state endpoint to check availability. Its `X-Hive-Revision` response header identifies the commit when Vercel supplies Git metadata. Verify production writes with the next genuine score update. [Live state](https://thehiveapp.vercel.app/api/state) · [Vercel Blob SDK](https://vercel.com/docs/vercel-blob/using-blob-sdk)

## Storage and old-cup cleanup

| Blob pathname | Purpose |
| --- | --- |
| `hive-december-2026/results.json` | Active league scores, point deductions and knockout pairings. |
| `thehive-results.json` | Previous cup. Deletion was requested. Its presence and deletion still require access to the owning Vercel project. |

To finish the cleanup, open the live project’s connected Blob store, select the exact root-level `thehive-results.json` file, delete it if present and verify that it is absent. **Reset all results** in the admin app clears the active December competition.

## Code and verification

| Location | Responsibility |
| --- | --- |
| `src/tournament.js` | Teams, fixture IDs, table ranking and knockout progression. |
| `src/Matchday.jsx`, `src/match-ui.jsx` | Public screens and the team badges shared by fixtures and standings. |
| `src/App.jsx`, `src/AdminLeague.jsx` | Admin login, score entry, deductions, pairing selection and timer controls. |
| `api/`, `src/blob-api.js` | Authenticated writes, public reads and private Blob persistence. |
| `tests/score-storage.test.js` | Real Blob SDK calls against an isolated loopback store, including conflicting and repeated saves. |

Run `npm ci`, `npm test` and `npm run build`. Use `npm run dev` for the Vite interface. For a full local Vercel session, use `vercel dev` with `ADMIN_PASSWORD` and a preview-only private `BLOB_READ_WRITE_TOKEN`. Keep credentials and the original chat exports out of deployment assets. [Project setup](README.md)
