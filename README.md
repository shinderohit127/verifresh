# VeriFresh

VeriFresh helps the person receiving a produce delivery record its condition before the truck leaves. They photograph the produce, get an AI grade of its visible condition, accept or reject the delivery, and send the supplier a report that shows whether anything was changed afterwards.

**[Try the live demo](https://verifresh-0xba.onrender.com)**: no sign-up, and four sample deliveries to grade. The free server sleeps when idle, so the first visit can take about a minute to load.

[![VeriFresh in use: a rotting tomato is graded "Poor", the receiver rejects the delivery with a reason, and the report opens showing "Unchanged since it was sent".](brag-output/preview.gif)](https://cdn.jsdelivr.net/gh/shinderohit127/verifresh@main/brag-output/brag.mp4)

**[Watch it with sound](https://cdn.jsdelivr.net/gh/shinderohit127/verifresh@main/brag-output/brag.mp4)** (25 seconds).

**Status:** v1 is live. In a held-out test the AI grade matched the label on 68.3% (205 of 300) of photos. [Details and limits](#accuracy).

## How it works

1. The receiver takes or uploads a photo and enters the produce and supplier.
2. Gemini grades the visible condition as good, fair, poor or "no grade", and lists the defects it sees.
3. The receiver decides. The grade is advice, and the report says when the two differ.
4. The report link carries a fingerprint of the record. Opening it checks the photo, grade and decision against that fingerprint.

## Decisions and their limits

- **Visible condition only.** A photo can't show internal rot or whether food is safe to eat, so the app never says so.
- **Hash-chained records instead of a blockchain.** Each record's SHA-256 fingerprint includes the one before it. Because the link holds a copy, even a rewrite of the whole database shows up. This proves the record hasn't changed since it was saved. It doesn't prove where the photo was taken.
- **No sign-up.** Each device gets an anonymous workspace. Clearing browser data loses access to its list, but shared reports keep working.
- **Daily limits.** Grading is capped per device and across the whole demo, so a public link can't run up a bill.

The full reasoning is in the [requirements](.claude/prds/verifresh.prd.md).

## Stack

Expo and React Native (web build today; iOS checked only in Expo Go on a simulator, Android untested), a TypeScript API on Node with Hono, PostgreSQL, and Gemini.

| Folder | Contents |
|---|---|
| `app/` | Screens |
| `api/` | API, grading, record chain, tests |
| `shared/` | Data shapes used by both |
| `eval/` | Accuracy test |

## Run it

Needs Node 24 or later. No database setup: without `DATABASE_URL` it uses a built-in one stored in `.data/`.

```bash
npm install
cp .env.example .env   # add a Gemini key, or set GRADER=fake
npm run build
npm start              # http://localhost:3001
```

To try it in the iOS simulator, keep `npm start` running and, in a second terminal:

```bash
cd app && EXPO_PUBLIC_API_URL=http://localhost:3001 npx expo start --go --localhost --ios
```

Checks: `npm test`, `npm run typecheck` and `npm run lint -w app`.

## Accuracy

Measured on January 1, 2027 with `gemini-3.5-flash-lite` and prompt version 2, on 300 AgriFreshNET photos that were not used to tune the prompt.

| Measure | Result | 95% range |
|---|---|---|
| Grade matched the label | 68.3% (205 of 300) | 63-73% |
| Rotten item graded good | 0 of 100 | 0-4% |
| Declined to grade | 0 of 300 | 0-1% |

| Label | Graded good | Graded fair | Graded poor |
|---|---|---|---|
| Good (fresh) | 60 | 34 | 6 |
| Fair (semi-fresh) | 17 | 63 | 20 |
| Poor (rotten) | 0 | 18 | 82 |

It is most reliable on rotten produce and weakest at telling good from fair. What the number does not show:

- **Real deliveries.** The photos show single items on a plain background, not crates at a dock.
- **Your mix of produce.** The test uses 100 photos per label. Real deliveries would have a different mix, so the overall figure would differ.
- **Looks alone.** The labels appear to follow the item's age in days, so some disagree with how it looks.
- **Full separation.** No photo is in both halves, but about 10 of the 300 closely resemble a tuning photo.

All grades are in [`eval/results/`](eval/results). The prompt was not changed after this test.

### Run the test

Extract [AgriFreshNET](https://data.mendeley.com/datasets/42m5tb7yv9) (CC BY 4.0) into `eval/data/`, then:

```bash
npm run eval -- --per-label 40            # tuning photos, for improving the prompt
npm run eval -- --per-label 100 --final   # held-out photos, the number to publish
```

It compares grades with the dataset's labels (fresh is good, semi-fresh is fair, rotten is poor) and reports agreement, how often rotten produce was graded good, and how often the model declined.

It sends 13 photos a minute, so the held-out test takes about 25 minutes. Gemini's free tier allowed 15 requests a minute and 500 a day when this was run. Progress is saved after every photo, so the same command picks up where it stopped. Don't publish a result marked "NOT COMPLETE": photos are graded in label order, so a partial figure is skewed.

It uses original photos only. The dataset's edited copies, exact duplicates and photos filed under two labels are left out, and each folder contributes about equally.

## Credits

The four sample deliveries in `api/samples/` use AgriFreshNET photos by Fouzia Risdin, Hafsha Salauddin, Tasniya Aziza Tufa and Md Jakir Hossain ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), resized. The supplier names are invented. The app shows the credit wherever a sample photo appears.

The video uses the same photos. Its music is from "Happy Beats / Business Moves Vol. 12" by Sascha Ende, [ende.app](https://ende.app/en) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), shortened and mixed with sound effects from [Kenney](https://kenney.nl/) (CC0).

## Deploy

`render.yaml` defines one free Render web service. Create a free Neon database, then create a Render Blueprint from this repository and enter `DATABASE_URL` and `GEMINI_API_KEY` when asked. On the free plan the service sleeps after 15 minutes without visitors and takes about a minute to wake.
