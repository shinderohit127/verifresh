# VeriFresh

Receiving inspection for small grocers and produce distributors: photo, AI grade of visible condition, human accept or reject, shareable tamper-evident report. It is a portfolio project, so the goal is a public demo that a visitor can finish in under a minute without signing up.

- Requirements and scope: `.claude/prds/verifresh.prd.md`
- Build plan: `.claude/plans/verifresh-mvp.plan.md`
- Setup, accuracy test and deployment: `README.md`
- Before changing anything in `app/`, read `app/AGENTS.md` (Expo rules; install packages the way it says).

## Commands

```bash
npm install
npm run build        # builds the web app into app/dist, which the API serves
npm start            # http://localhost:3001, reads .env
npm run dev:api      # API with reload
npm test             # all tests (vitest)
npm run typecheck    # shared, api, eval, then app
npm run eval         # accuracy test; needs a Gemini key and photos in eval/data/
```

`GRADER=fake npm start` works without a key and shows placeholder grades labeled "Test mode". The server loads `index.html` at startup, so restart it after a build. `.claude/launch.json` can start it either way.

## Layout

- `shared/`: zod schemas used by the API and the app. Change data shapes here first.
- `api/`: Hono on Node, run directly as TypeScript. `chain.ts` is the record chain, `grader.ts` the Gemini call, `db.ts` the schema.
- `app/`: Expo Router screens in `src/app/`, shared UI in `src/components/`, API calls in `src/lib/client.ts`.
- `eval/`: accuracy test. `photos.ts` picks the photos, `metrics.ts` scores.

## Rules

- Grade visible condition only. Never say or imply that food is safe to eat.
- The person decides. The AI grade is advice, and a photo that can't be graded gets no grade.
- Never claim accuracy that wasn't measured. Publish only the held-out result (`--final`), with the model, dataset and sample size. Don't tune the prompt on held-out photos.
- Raise `PROMPT_VERSION` in `api/src/grader.ts` whenever the prompt changes. Cached grades and eval results depend on it.
- `records` is append-only. Don't change how hashes are computed without a migration plan: existing report links would stop matching.
- Secrets go only in `.env` or the host's settings.
- Out of scope for v1: payments, supplier accounts, temperature sensors, shelf-life predictions, app store release.

## Gotchas

- The API runs without a build step, so imports need the `.ts` extension and syntax that needs compiling (enums, parameter properties) won't run.
- Neon project `verifresh-neon`: branch `production` is the live demo, `dev` is for tests. Never point local work at `production`. `neon checkout` and `neon env pull` write connection strings into `.env`; leave `DATABASE_URL` blank there for everyday work. Some networks' DNS refuses `*.neon.tech` addresses.
- Without `DATABASE_URL` the API uses PGlite, stored in `.data/`. Only one process can use that folder at a time. PGlite has one connection, so tests don't exercise real Postgres locking.
- `z.config({ jitless: true })` must stay at the top of `shared/src/index.ts`, or the browser's security policy reports errors.
- Record payloads are stored as text, not jsonb, because jsonb reorders keys and would change the hash.

## Status (January 2, 2027)

Live at https://verifresh-0xba.onrender.com (Render free plan, Neon `production`). Pushing to `main` does not redeploy it: Render isn't connected to GitHub, so use Manual Deploy in its dashboard. `verifresh.onrender.com` is someone else's app. Held-out accuracy is measured and published: 205 of 300 (68.3%), prompt version 2. Four credited samples are in `api/samples/`. Runs on iOS in Expo Go (simulator only; see README). Not done yet: standalone iOS build, anything on Android.

- The published figure lives in `shared/src/accuracy.ts` and `README.md`. `eval/published.test.ts` fails if either stops matching the results file, or if `PROMPT_VERSION` changes without a new held-out run.
- Sample photos are served exactly as stored. Re-encoding one changes its hash and drops its credit from reports.
- The Gemini key is on the free tier: 15 requests a minute and 500 a day when last run.
