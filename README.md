# Hive Football League · End of Year 2026

Seven squads play two league fixtures each. The app includes player search, team fixtures, league standings, knockout results, and an admin match timer.

## Run locally

Run `npm install` and `npm run dev` for the interface. API routes require Vercel Functions and a connected Blob store; use `vercel dev` with the project environment variables for full local testing. The public view is `/`, and `/admin` contains score controls and the local timer. `/timer` redirects to `/admin/timer` on Vercel.

`npm run build` creates `dist/`, `npm run preview` serves that build locally, and `npm test` runs the tournament tests.

## Vercel

The existing Vercel deployment hosts both the Vite app and the `/api/*` functions. No separate server is needed:

1. In the Vercel project, open **Storage → Create Database → Blob**. Choose a **private** store and connect it to this project. Vercel supplies `BLOB_READ_WRITE_TOKEN` automatically.
2. In **Settings → Environment Variables**, add `ADMIN_PASSWORD` for Production (and Preview if needed). Use a strong shared password.
3. Redeploy the latest commit so the functions receive both settings.
4. Open `/` on a phone and sign in at `/admin` to manage the tournament. Use an isolated preview store for test scores. Scores refresh every 10 seconds and when the page regains focus.

Use the Vite preset and `dist` output directory. The Blob Hobby free allowance has usage limits.

## Data and access

Results and semi-final pairings live in one private Vercel Blob and are shared across devices. A Vercel Function checks the password and issues an HTTP-only admin cookie. The match timer remains in the admin browser's local storage and is not shared across devices. Clearing that browser's data resets its timer but does not erase scores.

The December edition uses its own Blob path and browser timer key. Earlier cup data stays in its original storage.

Use the admin Queue to save live scores and mark full time. Final league scores update the table using three points for a win and one per team for a draw, then goal difference and goals scored. Under Standings, admins can enter a team's total disciplinary deduction. Once all seven league matches finish, confirm the semi-final pairings in the Queue. The organiser selects the qualifier when teams are tied across fourth place.

A tied knockout match requires penalty goals at full time. Correcting a result recalculates qualification and removes scores for invalidated matchups. The timer uses seven-minute halves and retains the two-minute break setting.

## Source of tournament facts

The December rosters, fixture poster, and supporting chat are in `newteams/`. The root exports describe the earlier cup. Keep private exports out of the web build.
