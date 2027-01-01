import { basename, dirname } from 'node:path';
import { PRODUCE, type Produce } from '@verifresh/shared';
import { labelFromPath, LABELS, type Label } from './metrics.ts';

/** `hash` is the SHA-256 of the file's contents. */
export interface Photo { path: string; hash: string }

/** AgriFreshNET names its rotated, recolored and cropped versions "aug_<number>_<original name>". */
export const isEditedCopy = (path: string) => /^aug_/i.test(basename(path));

/** Matches whole words, so "pineapple" is not an apple. */
export function produceFromPath(path: string): Produce {
  const words = path.replace(/[_-]/g, ' ');
  return PRODUCE.find((item) => new RegExp(`\\b${item}(e?s)?\\b`, 'i').test(words)) ?? 'other';
}

/** Splits photos about evenly by content, so identical photos always land on the same side. */
const isHeldOut = ({ hash }: Photo) => parseInt(hash[0]!, 16) >= 8;

/**
 * Picks the same photos every time: originals only, one of each, none with conflicting labels.
 * Takes turns between folders, because some kinds of produce have ten times more originals than others.
 */
export function selectPhotos(photos: Photo[], { perLabel, final }: { perLabel: number; final: boolean }) {
  const originals = photos.filter(({ path }) => !isEditedCopy(path) && labelFromPath(path));
  const identical = [...Map.groupBy(originals, ({ hash }) => hash).values()];
  const usable = identical.filter((group) => new Set(group.map(({ path }) => labelFromPath(path))).size === 1);
  const unique = usable.map((group) => group.toSorted((a, b) => (a.path < b.path ? -1 : 1))[0]!);

  const pool = unique.filter((photo) => isHeldOut(photo) === final).sort((a, b) => (a.hash < b.hash ? -1 : 1));
  const chosen = LABELS.flatMap((label: Label) => {
    const folders = Map.groupBy(pool.filter(({ path }) => labelFromPath(path) === label), ({ path }) => dirname(path));
    const queues = [...folders].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, queue]) => queue);
    const longest = Math.max(0, ...queues.map((queue) => queue.length));
    const inTurn = Array.from({ length: longest }, (_, turn) => queues.flatMap((queue) => queue[turn] ?? [])).flat();
    return inTurn.slice(0, perLabel).map(({ path }) => ({ path, label }));
  });

  const usableCount = usable.flat().length;
  return {
    chosen,
    excluded: {
      editedCopies: photos.filter(({ path }) => isEditedCopy(path)).length,
      conflictingLabels: originals.length - usableCount,
      duplicates: usableCount - unique.length,
    },
  };
}
