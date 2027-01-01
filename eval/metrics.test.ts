import { expect, it } from 'vitest';
import { interval, labelFromPath, summarize } from './metrics.ts';

it('reads labels from folder names', () => {
  expect(labelFromPath('Apple/Semi-Fresh/1.jpg')).toBe('fair');
  expect(labelFromPath('SemiFresh_Banana/1.jpg')).toBe('fair');
  expect(labelFromPath('fresh tomato/1.jpg')).toBe('good');
  expect(labelFromPath('Rotten_Carrot/1.jpg')).toBe('poor');
  expect(labelFromPath('misc/1.jpg')).toBeNull();
});

it('counts a declined photo as a miss and reports the costly mistake separately', () => {
  const summary = summarize([
    { label: 'good', grade: 'good' },
    { label: 'fair', grade: 'cannot_grade' },
    { label: 'poor', grade: 'good' },
    { label: 'poor', grade: 'poor' },
  ]);
  expect(summary.agreement).toMatchObject({ hits: 2, total: 4, rate: 0.5 });
  expect(summary.poorGradedGood).toMatchObject({ hits: 1, total: 2, rate: 0.5 });
  expect(summary.declined.hits).toBe(1);
});

it('matches a known Wilson interval', () => {
  const [low, high] = interval(8, 10);
  expect(low).toBeCloseTo(0.49, 2);
  expect(high).toBeCloseTo(0.943, 2);
});
