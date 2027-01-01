import { expect, it } from 'vitest';
import { produceFromPath, selectPhotos, type Photo } from './photos.ts';

const all = { perLabel: 100, final: false };
const paths = (photos: Photo[], options = all) => selectPhotos(photos, options).chosen.map(({ path }) => path);

it('names produce by whole words', () => {
  expect(produceFromPath('Processed Data/Fresh pineapple(1-15)/pineapple(3).jpeg')).toBe('other');
  expect(produceFromPath('Processed Data/Rotten_Apples/1.jpg')).toBe('apple');
  expect(produceFromPath('Processed Data/Semi fresh Tomato(10-24)/1.jpg')).toBe('tomato');
  expect(produceFromPath('Fresh Bell-Pepper/1.jpg')).toBe('bell pepper');
  expect(produceFromPath('Fresh eggplant(1-4)/1.jpg')).toBe('other');
});

it('leaves out edited copies, repeats, and photos with conflicting labels', () => {
  const { chosen, excluded } = selectPhotos([
    { path: 'Fresh Banana/a.jpg', hash: '1a' },
    { path: 'Fresh Banana/aug_7_a.jpg', hash: '1b' },
    { path: 'Fresh Banana/b.jpg', hash: '1a' },
    { path: 'Fresh Orange/c.jpg', hash: '2a' },
    { path: 'Semi fresh Orange/c.jpg', hash: '2a' },
    { path: 'Rotten Orange/d.jpg', hash: '3a' },
  ], all);
  expect(chosen).toEqual([
    { path: 'Fresh Banana/a.jpg', label: 'good' },
    { path: 'Rotten Orange/d.jpg', label: 'poor' },
  ]);
  expect(excluded).toEqual({ editedCopies: 1, conflictingLabels: 2, duplicates: 1 });
});

it('keeps tuning and held-out photos apart', () => {
  const photos = [...'0123456789abcdef'].map((digit) => ({ path: `Fresh Banana/${digit}.jpg`, hash: `${digit}0` }));
  const tuning = paths(photos);
  const heldOut = paths(photos, { ...all, final: true });
  expect(tuning).toHaveLength(8);
  expect(heldOut).toHaveLength(8);
  expect(tuning.filter((path) => heldOut.includes(path))).toEqual([]);
});

it('takes turns between folders and ignores the order files are listed in', () => {
  const photos = [
    ...['10', '11', '12', '13'].map((hash) => ({ path: `Fresh Tomato/${hash}.jpg`, hash })),
    { path: 'Fresh Papaya/20.jpg', hash: '20' },
  ];
  const picked = paths(photos, { ...all, perLabel: 3 });
  expect(picked).toEqual(['Fresh Papaya/20.jpg', 'Fresh Tomato/10.jpg', 'Fresh Tomato/11.jpg']);
  expect(paths(photos.toReversed(), { ...all, perLabel: 3 })).toEqual(picked);
});
