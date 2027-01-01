# Plan: VeriFresh MVP

Source: [PRD](../prds/verifresh.prd.md)

## Shape
One npm workspace, one deployable service. The API also serves the web build of the app, so the demo is a single URL.

| Folder | What it is |
|---|---|
| `shared/` | Zod schemas and types used by both sides |
| `api/` | Hono on Node, running TypeScript directly (no build step) |
| `app/` | Expo / React Native with Expo Router; exports to web |
| `eval/` | Accuracy test against labeled photos |

## Key decisions
| Decision | Choice | Reason |
|---|---|---|
| Local database | PGlite; `pg` when `DATABASE_URL` is set | Same Postgres SQL without installing a server |
| Photos | Re-encoded JPEG in Postgres | One service to run; re-encoding also strips GPS metadata |
| Source of truth | Append-only `records`, no mutable inspection table | The report is built only from hashed data |
| Record hashing | SHA-256 over the exact stored text plus the previous hash | `jsonb` reorders keys, so payloads are stored as text |
| Protection from a full rewrite | Share link carries the record hash | The supplier holds a copy the operator can't change |
| Access | Random workspace token per device | Keeps visitors' data apart without a sign-up |
| Grading | `gemini-3.5-flash-lite`, JSON schema output | Low cost; swap by env var if accuracy needs it |
| No API key | Server refuses to start unless `GRADER=fake` is set | A fake grade must never look real |

## API
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/workspaces` | Create an anonymous workspace, return its token |
| GET | `/api/inspections` | List this workspace's inspections |
| POST | `/api/inspections` | Upload a photo, grade it, write the first record |
| GET | `/api/inspections/:id` | One inspection |
| POST | `/api/inspections/:id/decision` | Accept or reject, write the second record |
| GET | `/api/reports/:id` | Public report for a decided inspection |
| GET | `/api/photos/:inspectionId` | Photo, by unguessable inspection id |
| GET | `/api/samples` | Sample photos for the demo |

## Order
1. Record chain, tests first: append, verify, detect edits, deletions and rewrites.
2. Grader: schema, prompt, fake grader, failure handling.
3. Routes: limits, workspace isolation, one decision per inspection.
4. App screens: home, new inspection, result and decision, public report.
5. Accuracy test script.
6. Full run in a browser, then deployment files.

## Needs the user
- Gemini API key, set by the user in `.env` and at the host.
- Approval to download the labeled dataset (329 MB, CC BY 4.0).
- Hosting and database accounts.
