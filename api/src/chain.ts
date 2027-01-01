import { createHash } from 'node:crypto';
import type { Query } from './db.ts';

export type RecordType = 'graded' | 'decided';

export interface ChainRecord {
  workspace_id: string;
  seq: number;
  type: RecordType;
  inspection_id: string;
  created_at: string;
  payload: string;
  prev_hash: string;
  hash: string;
}

export const GENESIS = '0'.repeat(64);

export const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');

export function recordHash(r: Omit<ChainRecord, 'hash'>): string {
  // A JSON array keeps field boundaries unambiguous, unlike joining strings.
  return sha256(JSON.stringify([r.workspace_id, r.seq, r.type, r.inspection_id, r.created_at, r.payload, r.prev_hash]));
}

/** Call inside a transaction: the row lock keeps two writers from taking the same position. */
export async function appendRecord(
  query: Query,
  entry: { workspaceId: string; type: RecordType; inspectionId: string; payload: unknown },
): Promise<ChainRecord> {
  await query('SELECT id FROM workspaces WHERE id = $1 FOR UPDATE', [entry.workspaceId]);
  const [last] = await query<{ seq: number; hash: string }>(
    'SELECT seq, hash FROM records WHERE workspace_id = $1 ORDER BY seq DESC LIMIT 1',
    [entry.workspaceId],
  );
  const unhashed = {
    workspace_id: entry.workspaceId,
    seq: (last?.seq ?? 0) + 1,
    type: entry.type,
    inspection_id: entry.inspectionId,
    created_at: new Date().toISOString(),
    payload: JSON.stringify(entry.payload),
    prev_hash: last?.hash ?? GENESIS,
  };
  const record: ChainRecord = { ...unhashed, hash: recordHash(unhashed) };
  await query(
    `INSERT INTO records (workspace_id, seq, type, inspection_id, created_at, payload, prev_hash, hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [record.workspace_id, record.seq, record.type, record.inspection_id, record.created_at, record.payload, record.prev_hash, record.hash],
  );
  return record;
}

/**
 * True when every record matches its hash and links to the one before it.
 * Two things it can't see alone: records removed from the end, and a full rewrite
 * by someone who controls the database. The fingerprint in a share link covers both.
 */
export function chainIsIntact(records: ChainRecord[]): boolean {
  let previous = GENESIS;
  return records.every((record, index) => {
    const ok = record.seq === index + 1 && record.prev_hash === previous && record.hash === recordHash(record);
    previous = record.hash;
    return ok;
  });
}

export const loadChain = (query: Query, workspaceId: string) =>
  query<ChainRecord>('SELECT * FROM records WHERE workspace_id = $1 ORDER BY seq', [workspaceId]);
