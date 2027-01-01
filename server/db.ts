import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

export type Row = Record<string, any>;
export type Query = (sql: string, params?: unknown[]) => Promise<Row[]>;

interface Database {
  query: Query;
  transaction<T>(fn: (query: Query) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id text PRIMARY KEY,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS letterboxd_profiles (
     user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
     username text NOT NULL,
     display_name text NOT NULL,
     bio text,
     avatar_url text,
     confirmed_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS films (
     id serial PRIMARY KEY,
     title text NOT NULL,
     title_key text NOT NULL,
     year integer NOT NULL DEFAULT 0,
     UNIQUE (title_key, year)
   )`,
  // One row per log of a film. entry_date is '' when the source gives no date.
  `CREATE TABLE IF NOT EXISTS diary_entries (
     id text NOT NULL,
     user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     film_id integer NOT NULL REFERENCES films(id),
     entry_date text NOT NULL DEFAULT '',
     occurrence integer NOT NULL DEFAULT 0,
     is_diary boolean NOT NULL,
     watched_date text,
     logged_date text,
     rating real,
     rewatch boolean NOT NULL DEFAULT false,
     tags jsonb NOT NULL DEFAULT '[]',
     source text NOT NULL,
     letterboxd_uri text,
     poster_url text,
     custom_poster_url text,
     tmdb_poster_url text,
     poster_source text,
     tmdb_movie_id integer,
     imported_at text NOT NULL,
     PRIMARY KEY (user_id, id),
     UNIQUE (user_id, film_id, entry_date, occurrence)
   )`,
  `CREATE INDEX IF NOT EXISTS diary_entries_user_date ON diary_entries (user_id, entry_date DESC)`,
  `CREATE TABLE IF NOT EXISTS reviews (
     user_id text NOT NULL,
     diary_entry_id text NOT NULL,
     body text NOT NULL,
     PRIMARY KEY (user_id, diary_entry_id),
     FOREIGN KEY (user_id, diary_entry_id) REFERENCES diary_entries(user_id, id) ON DELETE CASCADE
   )`,
  `CREATE TABLE IF NOT EXISTS import_jobs (
     id text PRIMARY KEY,
     user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     source text NOT NULL,
     label text NOT NULL,
     status text NOT NULL,
     found integer NOT NULL DEFAULT 0,
     added integer NOT NULL DEFAULT 0,
     updated integer NOT NULL DEFAULT 0,
     warnings jsonb NOT NULL DEFAULT '[]',
     error text,
     created_at timestamptz NOT NULL DEFAULT now(),
     finished_at timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS import_jobs_user ON import_jobs (user_id, created_at DESC)`,
];

// DATABASE_URL uses that Postgres. Without it, an embedded Postgres (PGlite)
// keeps the same schema under server/data, which does not survive a redeploy.
async function open(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  let database: Database;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 8 });
    pool.on('error', (err) => console.error('[FRAME DB]', err.message));
    database = {
      query: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
      async transaction(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await fn(async (sql, params) => (await client.query(sql, params as unknown[])).rows);
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR || path.join(DATA_DIR, 'pg');
    if (!dir.startsWith('memory://')) fs.mkdirSync(path.dirname(dir), { recursive: true });
    const lite = new PGlite(dir);
    database = {
      query: async (sql, params) => (await lite.query<Row>(sql, params as any[])).rows,
      transaction: (fn) =>
        lite.transaction((tx) => fn(async (sql, params) => (await tx.query<Row>(sql, params as any[])).rows)) as Promise<any>,
      close: () => lite.close(),
    };
  }
  for (const statement of SCHEMA) await database.query(statement);
  // An import interrupted by a restart never finishes; let the user retry it.
  await database.query(
    `UPDATE import_jobs SET status = 'failed', error = 'Interrupted by a server restart.', finished_at = now()
     WHERE status = 'running' AND created_at < now() - interval '10 minutes'`
  );
  return database;
}

let opening: Promise<Database> | null = null;

export function db(): Promise<Database> {
  opening ??= open().catch((err) => {
    opening = null;
    throw err;
  });
  return opening;
}

export async function closeDb(): Promise<void> {
  if (!opening) return;
  const current = await opening;
  opening = null;
  await current.close();
}
