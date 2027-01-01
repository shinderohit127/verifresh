/**
 * Measures how often the grader agrees with human freshness labels.
 *
 *   npm run eval -- --per-label 40            tuning photos (use these while changing the prompt)
 *   npm run eval -- --per-label 100 --final   held-out photos (the only number to publish)
 *
 * Put the extracted dataset in eval/data/. The same photos are picked every time.
 * Progress is saved after every photo. If a run stops early, run it again to grade only what is missing.
 * Gemini's free tier allows 15 requests a minute. On a paid tier, add --per-minute 200.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { geminiGrader, prompt, PROMPT_VERSION } from '../api/src/grader.ts';
import { summarize, type Outcome } from './metrics.ts';
import { isEditedCopy, produceFromPath, selectPhotos, type Photo } from './photos.ts';

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    'per-label': { type: 'string', default: '40' },
    'per-minute': { type: 'string', default: '13' },
    final: { type: 'boolean', default: false },
  },
});
const perLabel = Number(values['per-label']);
if (!Number.isInteger(perLabel) || perLabel < 1) throw new Error('--per-label must be a whole number above 0.');
const perMinute = Number(values['per-minute']);
if (!(perMinute > 0)) throw new Error('--per-minute must be above 0.');
if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is missing. Add it to .env first.');

const here = fileURLToPath(new URL('./', import.meta.url));
const files = (await readdir(`${here}data`, { recursive: true, withFileTypes: true }).catch(() => []))
  .filter((entry) => entry.isFile() && /\.(jpe?g|png|webp)$/i.test(entry.name))
  .map((entry) => relative(`${here}data`, `${entry.parentPath}/${entry.name}`));

const photos: Photo[] = [];
for (const path of files) {
  // Edited copies are left out by name, so there is no need to read them.
  const hash = isEditedCopy(path) ? '' : createHash('sha256').update(await readFile(`${here}data/${path}`)).digest('hex');
  photos.push({ path, hash });
}
const { chosen, excluded } = selectPhotos(photos, { perLabel, final: values.final });
if (chosen.length === 0) throw new Error('No labeled photos found in eval/data/.');

const grader = geminiGrader(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL || undefined);

const split = values.final ? 'held-out' : 'tuning';
const file = `${here}results/${split}-${grader.model}-prompt${PROMPT_VERSION}.json`;
// Guards against reusing old grades if the prompt changed without a new PROMPT_VERSION.
const promptHash = createHash('sha256').update(prompt('other')).digest('hex');

type Result = Outcome & { path: string; summary: string };
const saved = await readFile(file, 'utf8').then(JSON.parse, () => null) as { promptHash?: string; results: Result[] } | null;
const isChosen = new Set(chosen.map(({ path }) => path));
const results = saved?.promptHash === promptHash ? saved.results.filter(({ path }) => isChosen.has(path)) : [];
const done = new Set(results.map(({ path }) => path));
const queue = chosen.filter(({ path }) => !done.has(path)).map((item) => ({ ...item, tries: 0 }));
if (done.size) console.log(`${done.size} photos were already graded.`);

const errors: string[] = [];
const report = () => ({
  model: grader.model, promptVersion: PROMPT_VERSION, promptHash, split,
  photos: chosen.length, missing: chosen.length - results.length, excluded, ...summarize(results),
});
const save = () => writeFile(file, `${JSON.stringify({ ...report(), results }, null, 2)}\n`);
await mkdir(`${here}results`, { recursive: true });

let nextStart = Date.now();
let saving = Promise.resolve();
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let item = queue.shift(); item; item = queue.shift()) {
    const startAt = Math.max(Date.now(), nextStart);
    nextStart = startAt + 60_000 / perMinute;
    await sleep(startAt - Date.now());
    try {
      const jpeg = await sharp(await readFile(`${here}data/${item.path}`))
        .rotate().resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
      const { grade, summary } = await grader.grade(jpeg, produceFromPath(item.path));
      results.push({ path: item.path, label: item.label, grade, summary });
      await (saving = saving.then(save));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(message);
      if (/per day/i.test(message)) queue.length = 0; // more requests today can't succeed
      else if (item.tries < 4) {
        queue.push({ ...item, tries: item.tries + 1 });
        if (/^(429|5\d\d)/.test(message)) nextStart = Math.max(nextStart, Date.now() + 30_000);
      }
    }
    process.stdout.write(`\r${results.length} of ${chosen.length}`);
  }
}));
await save();

const percent = ({ hits, total, rate, interval95 }: ReturnType<typeof report>['agreement']) =>
  rate === null ? 'no data' : `${(rate * 100).toFixed(1)}% (${hits} of ${total}; 95% range ${interval95.map((n) => (n * 100).toFixed(0)).join('-')}%)`;
const final = report();
console.log(`\n\nAgreement with labels: ${percent(final.agreement)}`);
console.log(`Poor graded good:      ${percent(final.poorGradedGood)}`);
console.log(`Declined to grade:     ${percent(final.declined)}`);
console.table(final.byLabel);
console.log(`Left out of the dataset: ${excluded.editedCopies} edited copies, ${excluded.duplicates} duplicates, ${excluded.conflictingLabels} with conflicting labels.`);
if (final.missing) {
  console.log(`NOT COMPLETE: ${final.missing} photos could not be graded. Run this again before using the numbers. Last error: ${errors.at(-1)}`);
  process.exitCode = 1;
}
console.log(`Saved to ${relative(process.cwd(), file)}`);
