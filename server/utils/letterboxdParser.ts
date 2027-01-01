import { createHash } from 'node:crypto';
import AdmZip from 'adm-zip';
import { parse } from 'csv-parse/sync';
import { v4 as uuidv4 } from 'uuid';
import type { LetterboxdReview } from '../store.js';

export interface ParsedProfile {
  username?: string;
  displayName?: string;
  bio?: string;
  gravatarUrl?: string;
}

export interface LetterboxdParseResult {
  entries: LetterboxdReview[];
  profile: ParsedProfile | null;
  filesProcessed: string[];
  warnings: string[];
  partial: boolean;
  stats: {
    totalEntries: number;
    withReviews: number;
    withRatings: number;
    rewatches: number;
  };
}

type CsvRow = Record<string, string>;

function normalizeKey(title: string, year: number | null): string {
  return `${title.trim().toLowerCase()}::${year ?? ''}`;
}

function parseRating(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = raw.trim();
  const num = Number(cleaned);
  if (!Number.isNaN(num) && num >= 0 && num <= 5) {
    return Math.round(num * 2) / 2;
  }
  // Handle star symbol strings like "★★★★½"
  const fullStars = (cleaned.match(/★/g) || []).length;
  const halfStar = cleaned.includes('½') ? 0.5 : 0;
  if (fullStars > 0 || halfStar > 0) {
    return Math.min(5, fullStars + halfStar);
  }
  return null;
}

function parseYear(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return null;
  const num = Number.parseInt(raw.trim(), 10);
  if (!Number.isNaN(num) && num >= 1880 && num <= 2100) {
    return num;
  }
  return null;
}

function parseTags(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

function parseCsvBuffer(buffer: Buffer): CsvRow[] {
  const text = buffer.toString('utf-8').replace(/^\uFEFF/, '');
  if (!text.trim()) return [];
  return parse(text, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    trim: false,
  }) as CsvRow[];
}

function getField(row: CsvRow, ...names: string[]): string {
  for (const name of names) {
    if (row[name] !== undefined) return row[name];
    const matchKey = Object.keys(row).find((k) => k.trim().toLowerCase() === name.toLowerCase());
    if (matchKey && row[matchKey] !== undefined) return row[matchKey];
  }
  return '';
}

function stripReviewHtml(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<\/?blockquote[^>]*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function detectCsvKind(filename: string, rows: CsvRow[]): 'reviews' | 'diary' | 'ratings' | 'watched' | 'profile' | 'unknown' {
  const lower = filename.toLowerCase();
  // Explicitly ignore watchlist, lists, likes, comments, etc.
  if (
    lower.includes('watchlist') ||
    lower.includes('likes') ||
    lower.includes('lists') ||
    lower.includes('comments')
  ) {
    return 'unknown';
  }
  if (lower.endsWith('profile.csv')) return 'profile';
  if (lower.endsWith('reviews.csv')) return 'reviews';
  if (lower.endsWith('diary.csv')) return 'diary';
  if (lower.endsWith('ratings.csv')) return 'ratings';
  if (lower.endsWith('watched.csv')) return 'watched';

  if (rows.length === 0) return 'unknown';
  const headers = Object.keys(rows[0]).map((h) => h.trim().toLowerCase());
  if (headers.includes('username') && headers.includes('date joined')) return 'profile';
  if (headers.includes('review')) return 'reviews';
  if (headers.includes('watched date') || headers.includes('rewatch')) return 'diary';
  if (headers.includes('rating')) return 'ratings';
  if (headers.includes('name') && headers.includes('year')) return 'watched';
  return 'unknown';
}

const ALLOWED_ZIP_FILES = new Set([
  'reviews.csv',
  'diary.csv',
  'ratings.csv',
  'watched.csv',
  'profile.csv',
]);

export function parseLetterboxdUpload(
  files: Array<{ originalname: string; buffer: Buffer }>
): LetterboxdParseResult {
  const csvSources: Array<{ name: string; buffer: Buffer }> = [];

  for (const file of files) {
    const lower = file.originalname.toLowerCase();
    if (lower.endsWith('.zip')) {
      const zip = new AdmZip(file.buffer);
      const zipEntries = zip.getEntries();
      // Guard against zip bombs: check declared sizes before inflating anything.
      if (zipEntries.reduce((sum, e) => sum + e.header.size, 0) > 150 * 1024 * 1024) {
        throw new Error('That ZIP is too large once unpacked.');
      }
      for (const entry of zipEntries) {
        if (entry.isDirectory) continue;
        const entryName = entry.entryName.replace(/\\/g, '/').replace(/^\/+/, '');
        const lowerPath = entryName.toLowerCase();
        // Skip subfolders like deleted/, orphaned/, likes/, lists/ and skip watchlist.csv!
        if (
          lowerPath.includes('deleted/') ||
          lowerPath.includes('orphaned/') ||
          lowerPath.includes('likes/') ||
          lowerPath.includes('lists/')
        ) {
          continue;
        }
        const baseName = entryName.split('/').pop() || entryName;
        if (ALLOWED_ZIP_FILES.has(baseName.toLowerCase())) {
          csvSources.push({ name: baseName, buffer: entry.getData() });
        }
      }
    } else if (lower.endsWith('.csv')) {
      csvSources.push({ name: file.originalname, buffer: file.buffer });
    }
  }

  if (csvSources.length === 0) {
    throw new Error('No supported Letterboxd .csv or .zip files found in upload.');
  }

  const now = new Date().toISOString();
  const reviewsList: LetterboxdReview[] = [];
  const diaryList: LetterboxdReview[] = [];
  const ratingsMap = new Map<string, { rating: number; date: string | null; uri: string | null }>();
  const watchedList: LetterboxdReview[] = [];
  let profile: ParsedProfile | null = null;
  const filesProcessed: string[] = [];
  const warnings: string[] = [];
  let partial = false;

  for (const source of csvSources) {
    let rows: CsvRow[];
    try {
      rows = parseCsvBuffer(source.buffer);
    } catch {
      warnings.push(`${source.name} could not be read and was not imported.`);
      partial = true;
      continue;
    }

    const kind = detectCsvKind(source.name, rows);
    if (kind === 'unknown') continue;
    filesProcessed.push(source.name);

    if (kind === 'profile' && rows.length > 0) {
      const row = rows[0];
      const username = getField(row, 'Username').trim();
      const given = getField(row, 'Given Name').trim();
      const family = getField(row, 'Family Name').trim();
      const displayName = [given, family].filter(Boolean).join(' ') || username;
      const bio = getField(row, 'Bio').trim();
      const email = getField(row, 'Email Address').trim().toLowerCase();
      profile = {
        gravatarUrl: email
          ? `https://gravatar.com/avatar/${createHash('sha256').update(email).digest('hex')}?s=256&d=404`
          : undefined,
        username: username || undefined,
        displayName: displayName || undefined,
        bio: bio || undefined,
      };
      continue;
    }

    const untitled = rows.filter((row) => !getField(row, 'Name', 'Title', 'Film').trim()).length;
    if (untitled) {
      warnings.push(`${source.name}: ${untitled} row(s) without a film title were skipped.`);
      partial = true;
    }

    for (const row of rows) {
      const title = getField(row, 'Name', 'Title', 'Film').trim();
      if (!title) continue;
      const year = parseYear(getField(row, 'Year'));
      const rating = parseRating(getField(row, 'Rating'));
      const loggedDate = getField(row, 'Date').trim() || null;
      const watchedDate = getField(row, 'Watched Date').trim() || loggedDate;
      const uri = getField(row, 'Letterboxd URI', 'URI', 'URL').trim() || null;
      const rewatchRaw = getField(row, 'Rewatch').trim().toLowerCase();
      const rewatch = rewatchRaw === 'yes' || rewatchRaw === 'true' || rewatchRaw === '1';
      const tags = parseTags(getField(row, 'Tags'));
      const reviewText = stripReviewHtml(getField(row, 'Review', 'Review Text'));

      if (kind === 'ratings') {
        if (rating !== null) {
          ratingsMap.set(normalizeKey(title, year), { rating, date: loggedDate, uri });
        }
        // Also keep as fallback entry if film isn't in reviews/diary
        watchedList.push({
          id: uuidv4(),
          title,
          year,
          rating,
          reviewText: '',
          watchedDate: loggedDate,
          loggedDate,
          rewatch: false,
          tags: [],
          letterboxdUri: uri,
          source: 'ratings',
          importedAt: now,
        });
      } else if (kind === 'reviews') {
        reviewsList.push({
          id: uuidv4(),
          title,
          year,
          rating,
          reviewText,
          watchedDate,
          loggedDate,
          rewatch,
          tags,
          letterboxdUri: uri,
          source: 'reviews',
          importedAt: now,
        });
      } else if (kind === 'diary') {
        diaryList.push({
          id: uuidv4(),
          title,
          year,
          rating,
          reviewText,
          watchedDate,
          loggedDate,
          rewatch,
          tags,
          letterboxdUri: uri,
          source: 'diary',
          importedAt: now,
        });
      } else if (kind === 'watched') {
        watchedList.push({
          id: uuidv4(),
          title,
          year,
          rating,
          reviewText: '',
          watchedDate: loggedDate,
          loggedDate,
          rewatch: false,
          tags: [],
          letterboxdUri: uri,
          source: 'watched',
          importedAt: now,
        });
      }
    }
  }

  // Merge smartly:
  // 1. Start with all written reviews (preserving multiple logs if same film reviewed twice).
  // 2. Enrich reviews with rating from ratingsMap if missing.
  // 3. Add diary entries that don't duplicate an existing review on the same film+date.
  // 4. Add ratings/watched entries for films not already represented.
  const merged: LetterboxdReview[] = [];
  const seenFilmDate = new Set<string>();
  const seenFilms = new Set<string>();

  for (const rev of reviewsList) {
    const filmKey = normalizeKey(rev.title, rev.year);
    if (rev.rating === null && ratingsMap.has(filmKey)) {
      rev.rating = ratingsMap.get(filmKey)!.rating;
    }
    const dateKey = `${filmKey}::${rev.watchedDate || rev.loggedDate || ''}`;
    seenFilmDate.add(dateKey);
    seenFilms.add(filmKey);
    merged.push(rev);
  }

  for (const entry of diaryList) {
    const filmKey = normalizeKey(entry.title, entry.year);
    const dateKey = `${filmKey}::${entry.watchedDate || entry.loggedDate || ''}`;
    if (seenFilmDate.has(dateKey)) continue;
    if (entry.rating === null && ratingsMap.has(filmKey)) {
      entry.rating = ratingsMap.get(filmKey)!.rating;
    }
    seenFilmDate.add(dateKey);
    seenFilms.add(filmKey);
    merged.push(entry);
  }

  for (const entry of watchedList) {
    const filmKey = normalizeKey(entry.title, entry.year);
    if (seenFilms.has(filmKey)) continue;
    if (entry.rating === null && ratingsMap.has(filmKey)) {
      entry.rating = ratingsMap.get(filmKey)!.rating;
    }
    seenFilms.add(filmKey);
    merged.push(entry);
  }

  // Sort newest watched/logged date first, prioritizing entries with reviews when dates match
  merged.sort((a, b) => {
    const dateA = a.watchedDate || a.loggedDate || '';
    const dateB = b.watchedDate || b.loggedDate || '';
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return (b.reviewText ? 1 : 0) - (a.reviewText ? 1 : 0);
  });

  return {
    entries: merged,
    profile,
    filesProcessed,
    warnings,
    partial,
    stats: {
      totalEntries: merged.length,
      withReviews: merged.filter((e) => e.reviewText.trim().length > 0).length,
      withRatings: merged.filter((e) => e.rating !== null).length,
      rewatches: merged.filter((e) => e.rewatch).length,
    },
  };
}
