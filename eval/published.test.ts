import { readFileSync } from 'node:fs';
import { ACCURACY } from '@verifresh/shared';
import { expect, it } from 'vitest';
import { PROMPT_VERSION } from '../api/src/grader.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const report = JSON.parse(read(`./results/held-out-${ACCURACY.model}-prompt${ACCURACY.promptVersion}.json`));

it('publishes a complete held-out result for the prompt in use', () => {
  expect(ACCURACY.promptVersion).toBe(PROMPT_VERSION);
  expect(report).toMatchObject({ split: 'held-out', model: ACCURACY.model, promptVersion: PROMPT_VERSION, missing: 0 });
});

it('shows the numbers that were measured', () => {
  expect({
    photos: report.agreement.total,
    matched: report.agreement.hits,
    range95: report.agreement.interval95.map((rate: number) => Math.round(rate * 100)),
    poorPhotos: report.poorGradedGood.total,
    poorGradedGood: report.poorGradedGood.hits,
    poorGradedFair: report.byLabel.poor.fair,
  }).toEqual({
    photos: ACCURACY.photos,
    matched: ACCURACY.matched,
    range95: ACCURACY.range95,
    poorPhotos: ACCURACY.poorPhotos,
    poorGradedGood: ACCURACY.poorGradedGood,
    poorGradedFair: ACCURACY.poorGradedFair,
  });
  expect(read('../README.md')).toContain(`${(report.agreement.rate * 100).toFixed(1)}% (${ACCURACY.matched} of ${ACCURACY.photos})`);
});
