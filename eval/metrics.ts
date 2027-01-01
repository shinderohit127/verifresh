import type { Grade } from '@verifresh/shared';

export type Label = 'good' | 'fair' | 'poor';
export const LABELS: Label[] = ['good', 'fair', 'poor'];
export interface Outcome { label: Label; grade: Grade }

/** Folder names in the dataset say fresh, semi-fresh or rotten. "Semi" must be checked before "fresh". */
export function labelFromPath(path: string): Label | null {
  const name = path.toLowerCase();
  if (/semi/.test(name)) return 'fair';
  if (/rotten|spoil/.test(name)) return 'poor';
  if (/fresh/.test(name)) return 'good';
  return null;
}

/** 95% Wilson interval: stays sensible for small samples and for rates near 0 or 1. */
export function interval(hits: number, total: number): [number, number] {
  if (total === 0) return [0, 1];
  const z = 1.96;
  const p = hits / total;
  const denominator = 1 + z ** 2 / total;
  const center = (p + z ** 2 / (2 * total)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p)) / total + z ** 2 / (4 * total ** 2))) / denominator;
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

const rate = (hits: number, total: number) => ({ hits, total, rate: total ? hits / total : null, interval95: interval(hits, total) });

export function summarize(outcomes: Outcome[]) {
  const poor = outcomes.filter((o) => o.label === 'poor');
  return {
    // A photo the model declined to grade counts as a miss, so refusing can't raise the score.
    agreement: rate(outcomes.filter((o) => o.grade === o.label).length, outcomes.length),
    poorGradedGood: rate(poor.filter((o) => o.grade === 'good').length, poor.length),
    declined: rate(outcomes.filter((o) => o.grade === 'cannot_grade').length, outcomes.length),
    byLabel: Object.fromEntries(
      LABELS.map((label) => {
        const rows = outcomes.filter((o) => o.label === label);
        const count = (grade: Grade) => rows.filter((o) => o.grade === grade).length;
        return [label, { good: count('good'), fair: count('fair'), poor: count('poor'), cannot_grade: count('cannot_grade') }];
      }),
    ),
  };
}
