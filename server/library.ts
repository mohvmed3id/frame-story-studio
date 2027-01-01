import { v4 as uuidv4 } from 'uuid';
import { db, type Query, type Row } from './db.js';
import { readStore, type LetterboxdReview } from './store.js';

const uid = (sessionId?: string) => sessionId || 'default';
const titleKey = (title: string) => title.trim().toLowerCase();
const textKey = (text: string) => text.replace(/\s+/g, '').toLowerCase();

export interface MergeResult {
  added: number;
  updated: number;
}

export interface Profile {
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
}

/** Creates the user row and, once, copies reviews saved by the earlier JSON store. */
export async function ensureUser(sessionId?: string): Promise<string> {
  const userId = uid(sessionId);
  const database = await db();
  if ((await database.query('SELECT 1 FROM users WHERE id = $1', [userId])).length) return userId;
  const store = readStore(sessionId);
  await database.transaction(async (q) => {
    const created = await q('INSERT INTO users (id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id', [userId]);
    if (!created.length) return;
    if (store.reviews.length) await merge(q, userId, store.reviews);
    const s = store.settings;
    if (s.letterboxdConnected) {
      await writeProfile(q, userId, {
        username: s.username,
        displayName: s.displayName,
        avatarUrl: s.avatarUrl,
        bio: null,
      });
    }
  });
  return userId;
}

async function writeProfile(q: Query, userId: string, p: Profile): Promise<void> {
  await q(
    `INSERT INTO letterboxd_profiles (user_id, username, display_name, bio, avatar_url)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id) DO UPDATE SET
       username = excluded.username,
       display_name = excluded.display_name,
       bio = COALESCE(excluded.bio, CASE WHEN letterboxd_profiles.username = excluded.username THEN letterboxd_profiles.bio END),
       avatar_url = excluded.avatar_url,
       updated_at = now()`,
    [userId, p.username, p.displayName, p.bio, p.avatarUrl]
  );
}

export async function saveProfile(sessionId: string | undefined, profile: Profile): Promise<void> {
  const userId = await ensureUser(sessionId);
  await writeProfile((await db()).query, userId, profile);
}

export async function getProfile(sessionId?: string): Promise<Profile | null> {
  const userId = await ensureUser(sessionId);
  const [row] = await (await db()).query('SELECT * FROM letterboxd_profiles WHERE user_id = $1', [userId]);
  return row
    ? { username: row.username, displayName: row.display_name, bio: row.bio, avatarUrl: row.avatar_url }
    : null;
}

async function filmId(q: Query, cache: Map<string, number>, title: string, year: number | null): Promise<number> {
  const key = `${titleKey(title)}::${year ?? 0}`;
  let id = cache.get(key);
  if (id === undefined) {
    const [row] = await q(
      `INSERT INTO films (title, title_key, year) VALUES ($1, $2, $3)
       ON CONFLICT (title_key, year) DO UPDATE SET title_key = excluded.title_key
       RETURNING id`,
      [title.trim(), titleKey(title), year ?? 0]
    );
    id = row.id as number;
    cache.set(key, id);
  }
  return id;
}

async function setReview(q: Query, userId: string, entryId: string, body: string): Promise<void> {
  await q(
    `INSERT INTO reviews (user_id, diary_entry_id, body) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, diary_entry_id) DO UPDATE SET body = excluded.body`,
    [userId, entryId, body]
  );
}

/**
 * Adds entries without duplicating logs already stored. A log is identified by
 * film and date; several logs on one day are told apart by URI or review text.
 * Ratings/watched rows only mark a film as seen, so they fold into real logs.
 */
async function merge(q: Query, userId: string, entries: LetterboxdReview[]): Promise<MergeResult> {
  // Serialises concurrent imports by the same user.
  await q('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
  const existing = await q(
    `SELECT e.*, r.body FROM diary_entries e
     LEFT JOIN reviews r ON r.user_id = e.user_id AND r.diary_entry_id = e.id
     WHERE e.user_id = $1`,
    [userId]
  );
  const byFilm = new Map<number, Row[]>();
  const ids = new Set<string>();
  for (const row of existing) {
    (byFilm.get(row.film_id) ?? byFilm.set(row.film_id, []).get(row.film_id)!).push(row);
    ids.add(row.id);
  }

  const films = new Map<string, number>();
  const claimed = new Set<Row>();
  let added = 0;
  let updated = 0;
  // Real logs first, so that markers fold into them.
  const ordered = [...entries].sort((a, b) => Number(isMarker(a)) - Number(isMarker(b)));

  for (const item of ordered) {
    const film = await filmId(q, films, item.title, item.year);
    const rows = byFilm.get(film) ?? byFilm.set(film, []).get(film)!;
    const marker = isMarker(item);
    const date = marker ? '' : item.watchedDate || item.loggedDate || '';
    const text = item.reviewText.trim();

    let match: Row | undefined;
    if (marker) {
      match = rows[0];
    } else {
      const sameDay = rows.filter((r) => r.entry_date === date && !claimed.has(r));
      match =
        sameDay.find((r) => item.letterboxdUri && r.letterboxd_uri === item.letterboxdUri) ??
        sameDay.find((r) => textKey(r.body ?? '') === textKey(text)) ??
        sameDay.find((r) => !r.body || !text) ??
        // One stored and one incoming log that day: the review was edited.
        (sameDay.length === 1 &&
        entries.filter((e) => !isMarker(e) && titleKey(e.title) === titleKey(item.title) && e.year === item.year && (e.watchedDate || e.loggedDate || '') === date).length === 1
          ? sameDay[0]
          : undefined) ??
        rows.find((r) => !r.is_diary && !claimed.has(r));
    }

    if (!match) {
      const id = ids.has(item.id) ? uuidv4() : item.id;
      const occurrence = Math.max(-1, ...rows.filter((r) => r.entry_date === date).map((r) => r.occurrence)) + 1;
      const row: Row = {
        id,
        film_id: film,
        entry_date: date,
        occurrence,
        is_diary: !marker,
        watched_date: item.watchedDate,
        logged_date: item.loggedDate,
        rating: item.rating,
        rewatch: item.rewatch,
        tags: item.tags,
        source: item.source,
        letterboxd_uri: item.letterboxdUri,
        poster_url: item.posterUrl ?? null,
        custom_poster_url: item.customPosterUrl ?? null,
        tmdb_poster_url: item.tmdbPosterUrl ?? null,
        poster_source: item.posterSource ?? null,
        tmdb_movie_id: item.tmdbMovieId ?? null,
        imported_at: item.importedAt,
        body: text || null,
      };
      await q(
        `INSERT INTO diary_entries (id, user_id, film_id, entry_date, occurrence, is_diary, watched_date, logged_date,
           rating, rewatch, tags, source, letterboxd_uri, poster_url, custom_poster_url, tmdb_poster_url,
           poster_source, tmdb_movie_id, imported_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
        [id, userId, film, date, occurrence, row.is_diary, row.watched_date, row.logged_date, row.rating,
          row.rewatch, JSON.stringify(row.tags), row.source, row.letterboxd_uri, row.poster_url,
          row.custom_poster_url, row.tmdb_poster_url, row.poster_source, row.tmdb_movie_id, row.imported_at]
      );
      if (text) await setReview(q, userId, id, text);
      rows.push(row);
      claimed.add(row);
      ids.add(id);
      added++;
      continue;
    }

    if (!marker) claimed.add(match);
    const next: Row = { ...match };
    if (!marker && !match.is_diary) {
      // A real log replaces the marker that stood in for it.
      Object.assign(next, {
        is_diary: true,
        entry_date: date,
        occurrence: Math.max(-1, ...rows.filter((r) => r !== match && r.entry_date === date).map((r) => r.occurrence)) + 1,
        watched_date: item.watchedDate,
        logged_date: item.loggedDate,
        source: item.source,
        letterboxd_uri: item.letterboxdUri,
      });
    }
    // A newer log wins over stored values; a marker only fills gaps.
    next.rating = marker ? match.rating ?? item.rating : item.rating ?? match.rating;
    next.rewatch = match.rewatch || item.rewatch;
    next.tags = item.tags.length ? item.tags : match.tags;
    next.letterboxd_uri = next.letterboxd_uri ?? item.letterboxdUri;
    next.tmdb_movie_id = match.tmdb_movie_id ?? item.tmdbMovieId ?? null;
    if (item.customPosterUrl && match.poster_source !== 'manual') {
      next.custom_poster_url = next.poster_url = item.customPosterUrl;
      next.poster_source = item.posterSource ?? 'letterboxd';
    }
    const columns = ['is_diary', 'entry_date', 'occurrence', 'watched_date', 'logged_date', 'source', 'rating', 'rewatch',
      'tags', 'letterboxd_uri', 'tmdb_movie_id', 'custom_poster_url', 'poster_url', 'poster_source'];
    const newText = !marker && text && textKey(text) !== textKey(match.body ?? '') ? text : null;
    const changed = newText !== null || columns.some((c) => JSON.stringify(match![c]) !== JSON.stringify(next[c]));
    if (!changed) continue;
    await q(
      `UPDATE diary_entries SET ${columns.map((c, i) => `${c} = $${i + 3}`).join(', ')} WHERE user_id = $1 AND id = $2`,
      [userId, match.id, ...columns.map((c) => (c === 'tags' ? JSON.stringify(next.tags) : next[c]))]
    );
    if (newText) {
      await setReview(q, userId, match.id, newText);
      next.body = newText;
    }
    Object.assign(match, next);
    updated++;
  }
  return { added, updated };
}

function isMarker(e: LetterboxdReview): boolean {
  return (e.source === 'ratings' || e.source === 'watched') && !e.reviewText.trim();
}

export async function importEntries(
  sessionId: string | undefined,
  entries: LetterboxdReview[],
  { replace = false } = {}
): Promise<MergeResult> {
  const userId = await ensureUser(sessionId);
  return (await db()).transaction(async (q) => {
    if (replace) await q('DELETE FROM diary_entries WHERE user_id = $1', [userId]);
    return merge(q, userId, entries);
  });
}

const SELECT_ENTRY = `SELECT e.*, f.title, f.year, r.body FROM diary_entries e
  JOIN films f ON f.id = e.film_id
  LEFT JOIN reviews r ON r.user_id = e.user_id AND r.diary_entry_id = e.id`;

function toEntry(row: Row): LetterboxdReview {
  return {
    id: row.id,
    title: row.title,
    year: row.year || null,
    rating: row.rating,
    reviewText: row.body ?? '',
    watchedDate: row.watched_date,
    loggedDate: row.logged_date,
    rewatch: row.rewatch,
    tags: row.tags,
    letterboxdUri: row.letterboxd_uri,
    posterUrl: row.poster_url,
    customPosterUrl: row.custom_poster_url,
    tmdbPosterUrl: row.tmdb_poster_url,
    posterSource: row.poster_source,
    tmdbMovieId: row.tmdb_movie_id,
    source: row.source,
    importedAt: row.imported_at,
  };
}

export async function allEntries(sessionId?: string): Promise<LetterboxdReview[]> {
  const userId = await ensureUser(sessionId);
  const rows = await (await db()).query(`${SELECT_ENTRY} WHERE e.user_id = $1 ORDER BY e.entry_date DESC, e.id`, [userId]);
  return rows.map(toEntry);
}

export async function getEntry(sessionId: string | undefined, id: string): Promise<LetterboxdReview | null> {
  const userId = await ensureUser(sessionId);
  const [row] = await (await db()).query(`${SELECT_ENTRY} WHERE e.user_id = $1 AND e.id = $2`, [userId, id]);
  return row ? toEntry(row) : null;
}

export async function savePoster(sessionId: string | undefined, e: LetterboxdReview): Promise<void> {
  await (await db()).query(
    `UPDATE diary_entries SET poster_url = $3, custom_poster_url = $4, tmdb_poster_url = $5, poster_source = $6,
       tmdb_movie_id = $7 WHERE user_id = $1 AND id = $2`,
    [uid(sessionId), e.id, e.posterUrl ?? null, e.customPosterUrl ?? null, e.tmdbPosterUrl ?? null,
      e.posterSource ?? null, e.tmdbMovieId ?? null]
  );
}

export async function deleteEntries(sessionId?: string, id?: string): Promise<number> {
  const userId = await ensureUser(sessionId);
  const rows = await (await db()).query(
    `DELETE FROM diary_entries WHERE user_id = $1 ${id ? 'AND id = $2' : ''} RETURNING id`,
    id ? [userId, id] : [userId]
  );
  return rows.length;
}

export async function removeProfile(sessionId?: string): Promise<void> {
  const userId = await ensureUser(sessionId);
  await (await db()).query('DELETE FROM letterboxd_profiles WHERE user_id = $1', [userId]);
}

export async function libraryStats(sessionId?: string) {
  const userId = await ensureUser(sessionId);
  const [row] = await (await db()).query(
    `SELECT count(*)::int AS entries,
       count(r.diary_entry_id)::int AS reviews,
       count(*) FILTER (WHERE e.is_diary)::int AS diary,
       count(DISTINCT e.film_id)::int AS films
     FROM diary_entries e
     LEFT JOIN reviews r ON r.user_id = e.user_id AND r.diary_entry_id = e.id
     WHERE e.user_id = $1`,
    [userId]
  );
  return row as { entries: number; reviews: number; diary: number; films: number };
}

export interface LibraryFilters {
  search?: string;
  kind?: 'all' | 'reviewed' | 'logged';
  rating?: number | 'none' | null;
  year?: number | null;
  sort?: 'newest' | 'oldest';
  page?: number;
  pageSize?: number;
}

export async function libraryPage(sessionId: string | undefined, f: LibraryFilters) {
  const userId = await ensureUser(sessionId);
  const database = await db();
  const params: unknown[] = [userId];
  const where = ['e.user_id = $1'];
  const param = (value: unknown) => `$${params.push(value)}`;

  if (f.search) where.push(`strpos(f.title_key, ${param(titleKey(f.search))}) > 0`);
  if (f.rating === 'none') where.push('e.rating IS NULL');
  else if (f.rating != null) where.push(`e.rating = ${param(f.rating)}`);
  if (f.year != null) where.push(`f.year = ${param(f.year)}`);
  if (f.kind === 'reviewed') where.push('r.diary_entry_id IS NOT NULL');
  // Logged only: films that have no review on any of their logs.
  if (f.kind === 'logged') {
    where.push(`NOT EXISTS (SELECT 1 FROM diary_entries e2 JOIN reviews r2
      ON r2.user_id = e2.user_id AND r2.diary_entry_id = e2.id
      WHERE e2.user_id = e.user_id AND e2.film_id = e.film_id)`);
  }

  const from = `FROM diary_entries e JOIN films f ON f.id = e.film_id
    LEFT JOIN reviews r ON r.user_id = e.user_id AND r.diary_entry_id = e.id
    WHERE ${where.join(' AND ')}`;
  const [{ total }] = await database.query(`SELECT count(*)::int AS total ${from}`, params);
  const pageSize = Math.min(100, Math.max(1, Math.trunc(f.pageSize || 24)));
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Math.trunc(f.page || 1)));
  const direction = f.sort === 'oldest' ? 'ASC' : 'DESC';
  // Undated entries go last in either direction.
  const rows = await database.query(
    `SELECT e.*, f.title, f.year, r.body ${from}
     ORDER BY NULLIF(COALESCE(e.watched_date, e.logged_date), '') ${direction} NULLS LAST, f.title_key, e.id
     LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  const years = await database.query(
    `SELECT DISTINCT f.year FROM diary_entries e JOIN films f ON f.id = e.film_id
     WHERE e.user_id = $1 AND f.year > 0 ORDER BY f.year DESC`,
    [userId]
  );
  return { items: rows.map(toEntry), total: total as number, page, pages, pageSize, years: years.map((y) => y.year as number) };
}

export interface ImportJob {
  id: string;
  source: 'rss' | 'export';
  label: string;
  status: 'running' | 'completed' | 'partial' | 'failed';
  found: number;
  added: number;
  updated: number;
  warnings: string[];
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

function toJob(r: Row): ImportJob {
  return {
    id: r.id, source: r.source, label: r.label, status: r.status, found: r.found, added: r.added,
    updated: r.updated, warnings: r.warnings, error: r.error,
    createdAt: new Date(r.created_at).toISOString(),
    finishedAt: r.finished_at ? new Date(r.finished_at).toISOString() : null,
  };
}

export async function listJobs(sessionId?: string, limit = 10): Promise<ImportJob[]> {
  const userId = await ensureUser(sessionId);
  const rows = await (await db()).query(
    'SELECT * FROM import_jobs WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
    [userId, limit]
  );
  return rows.map(toJob);
}

export interface ImportSource {
  entries: LetterboxdReview[];
  warnings?: string[];
  partial?: boolean;
}

/** Records one import attempt. A failure is stored on the job and rethrown. */
export async function runImport<T extends ImportSource>(
  sessionId: string | undefined,
  source: 'rss' | 'export',
  label: string,
  load: () => Promise<T> | T,
  { replace = false } = {}
): Promise<{ job: ImportJob; data: T }> {
  const userId = await ensureUser(sessionId);
  const database = await db();
  const id = uuidv4();
  await database.query(
    `INSERT INTO import_jobs (id, user_id, source, label, status) VALUES ($1, $2, $3, $4, 'running')`,
    [id, userId, source, label]
  );
  try {
    const data = await load();
    const result = await importEntries(sessionId, data.entries, { replace });
    const [row] = await database.query(
      `UPDATE import_jobs SET status = $2, found = $3, added = $4, updated = $5, warnings = $6, finished_at = now()
       WHERE id = $1 RETURNING *`,
      [id, data.partial ? 'partial' : 'completed', data.entries.length, result.added, result.updated,
        JSON.stringify(data.warnings ?? [])]
    );
    return { job: toJob(row), data };
  } catch (err) {
    await database.query(`UPDATE import_jobs SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [
      id,
      err instanceof Error ? err.message : 'Import failed.',
    ]);
    throw err;
  }
}
