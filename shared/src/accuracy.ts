/** The published held-out result. `eval/published.test.ts` fails if it stops matching the results file or the current prompt. */
export const ACCURACY = {
  model: 'gemini-3.5-flash-lite',
  promptVersion: '2',
  testedOn: 'January 1, 2027',
  photos: 300,
  matched: 205,
  range95: [63, 73],
  poorPhotos: 100,
  poorGradedGood: 0,
  poorGradedFair: 18,
} as const;
