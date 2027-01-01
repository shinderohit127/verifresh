import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

export interface Db {
  query: Query;
  tx<T>(fn: (query: Query) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

// Payloads are text, not jsonb: jsonb reorders keys, which would change the hash.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS workspaces (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS photos (
  sha256 text PRIMARY KEY,
  jpeg bytea NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
  workspace_id uuid NOT NULL REFERENCES workspaces(id),
  seq integer NOT NULL,
  type text NOT NULL CHECK (type IN ('graded', 'decided')),
  inspection_id uuid NOT NULL,
  created_at text NOT NULL,
  payload text NOT NULL,
  prev_hash text NOT NULL,
  hash text NOT NULL,
  PRIMARY KEY (workspace_id, seq),
  UNIQUE (inspection_id, type)
);
CREATE TABLE IF NOT EXISTS grade_cache (
  key text PRIMARY KEY,
  result text NOT NULL
);
CREATE TABLE IF NOT EXISTS usage (
  day date NOT NULL,
  key text NOT NULL,
  count integer NOT NULL,
  PRIMARY KEY (day, key)
);
CREATE OR REPLACE FUNCTION records_are_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'records are append-only';
END $$;
CREATE OR REPLACE TRIGGER records_append_only
  BEFORE UPDATE OR DELETE ON records
  FOR EACH ROW EXECUTE FUNCTION records_are_append_only();
`;

/** Postgres when a URL is given, otherwise PGlite: on disk with a dataDir, in memory without. */
export async function openDb(options: { url?: string; dataDir?: string } = {}): Promise<Db> {
  if (options.url) {
    const pool = new pg.Pool({ connectionString: options.url, max: 5 });
    pool.on('error', (error) => console.error('Idle database connection failed:', error.message));
    await pool.query(SCHEMA);
    return {
      query: async (sql, params) => (await pool.query(sql, params)).rows,
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await fn(async (sql, params) => (await client.query(sql, params)).rows);
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK').catch(() => {});
          throw error;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }

  const lite = new PGlite(options.dataDir);
  await lite.exec(SCHEMA);
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await lite.query<T>(sql, params)).rows,
    tx: (fn) =>
      lite.transaction((t) =>
        fn(async <T>(sql: string, params?: unknown[]) => (await t.query<T>(sql, params)).rows),
      ),
    close: () => lite.close(),
  };
}
