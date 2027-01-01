import { v4 as uuidv4 } from 'uuid';
import type { LetterboxdReview, PosterSource } from '../store.js';
import { classifyLetterboxdPosterSource } from './letterboxdProfile.js';

export interface LetterboxdRssResult {
  username: string;
  displayName: string;
  profileUrl: string;
  entries: LetterboxdReview[];
  stats: {
    totalEntries: number;
    withReviews: number;
    withRatings: number;
    rewatches: number;
  };
}

export function normalizeLetterboxdUsername(input: string): string {
  let clean = input.trim();
  // Support full profile URLs like https://letterboxd.com/username/
  const urlMatch = clean.match(/letterboxd\.com\/([a-zA-Z0-9_-]+)/i);
  if (urlMatch) {
    clean = urlMatch[1];
  }
  clean = clean.replace(/^@+/, '').replace(/\/+$/, '').trim();
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(clean)) {
    throw new Error('Please enter a valid Letterboxd username (letters, numbers, underscore, or profile URL).');
  }
  return clean.toLowerCase();
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rdquo;/g, '”')
    .replace(/&ldquo;/g, '“')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…');
}

function extractTag(xml: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const m = xml.match(re);
  if (!m) return '';
  let content = m[1].trim();
  const cdata = content.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdata) content = cdata[1];
  return content.trim();
}

function parseDescription(descHtml: string): {
  posterUrl: string | null;
  posterSource: PosterSource | null;
  reviewText: string;
} {
  let posterUrl: string | null = null;
  let posterSource: PosterSource | null = null;
  const imgMatch = descHtml.match(/<img[^>]+src=["']((?:https?:)?\/\/[as]\.ltrbxd\.com\/[^"']+)["']/i);
  if (imgMatch) {
    const raw = imgMatch[1].startsWith('//') ? `https:${imgMatch[1]}` : imgMatch[1];
    posterUrl = `/api/image-proxy?url=${encodeURIComponent(raw)}`;
    posterSource = classifyLetterboxdPosterSource(raw);
  }

  // Remove the leading poster image paragraph
  let cleaned = descHtml.replace(/<p>\s*<img[^>]*>\s*<\/p>/gi, '');

  // Convert paragraph breaks and <br> into newlines
  cleaned = cleaned
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  cleaned = decodeHtmlEntities(cleaned)
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Letterboxd emits "Watched on Monday December 28, 2026." when there is no written review
  if (/^Watched on [A-Za-z]+ [A-Za-z]+ \d{1,2}, \d{4}\.?$/i.test(cleaned)) {
    cleaned = '';
  }
  // Also strip spoiler notice line if it's the only thing or keep text cleanly
  cleaned = cleaned.replace(/^This review may contain spoilers\.?\s*/i, '').trim();

  return { posterUrl, posterSource, reviewText: cleaned };
}

export async function fetchLetterboxdUserRss(rawUsername: string): Promise<LetterboxdRssResult> {
  const username = normalizeLetterboxdUsername(rawUsername);
  const feedUrl = `https://letterboxd.com/${username}/rss/`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  let response: Response;
  try {
    response = await fetch(feedUrl, {
      headers: {
        'User-Agent': 'FRAME-Studio/1.0 (+https://localhost)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeout);
    throw new Error(
      err instanceof Error && err.name === 'AbortError'
        ? 'Timed out connecting to Letterboxd. Please try again.'
        : 'Could not reach Letterboxd right now. Check your internet connection.'
    );
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 404) {
    throw new Error(`Letterboxd account "@${username}" was not found or is set to private.`);
  }
  if (!response.ok) {
    throw new Error(`Letterboxd returned HTTP ${response.status} for "@${username}".`);
  }

  const xml = await response.text();
  if (!xml.includes('<rss') && !xml.includes('<channel>')) {
    throw new Error(`Could not read public RSS feed for "@${username}".`);
  }

  const channelHeader = xml.split('<item>')[0] || '';
  const channelTitle = decodeHtmlEntities(extractTag(channelHeader, 'title'));
  const displayNameMatch = channelTitle.match(/^Letterboxd\s*[-–—]\s*(.+)$/i);
  let displayName = displayNameMatch ? displayNameMatch[1].trim() : username;

  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  const entries: LetterboxdReview[] = [];
  const now = new Date().toISOString();

  for (const itemXml of itemMatches) {
    const filmTitle = decodeHtmlEntities(extractTag(itemXml, 'letterboxd:filmTitle'));
    if (!filmTitle) continue; // Skip non-film items (e.g., lists)

    const creator = decodeHtmlEntities(extractTag(itemXml, 'dc:creator'));
    if (creator && displayName === username) {
      displayName = creator;
    }

    const yearRaw = extractTag(itemXml, 'letterboxd:filmYear');
    const year = yearRaw && /^\d{4}$/.test(yearRaw) ? Number.parseInt(yearRaw, 10) : null;

    const ratingRaw = extractTag(itemXml, 'letterboxd:memberRating');
    const ratingNum = ratingRaw ? Number(ratingRaw) : Number.NaN;
    const rating =
      !Number.isNaN(ratingNum) && ratingNum >= 0.5 && ratingNum <= 5
        ? Math.round(ratingNum * 2) / 2
        : null;

    const watchedDate = extractTag(itemXml, 'letterboxd:watchedDate') || null;
    const pubDateRaw = extractTag(itemXml, 'pubDate');
    const loggedDate = pubDateRaw
      ? new Date(pubDateRaw).toISOString().slice(0, 10)
      : watchedDate;

    const rewatchRaw = extractTag(itemXml, 'letterboxd:rewatch').toLowerCase();
    const rewatch = rewatchRaw === 'yes' || rewatchRaw === 'true';

    const link = extractTag(itemXml, 'link') || null;
    const tmdbRaw = extractTag(itemXml, 'tmdb:movieId');
    const tmdbMovieId = tmdbRaw && /^\d+$/.test(tmdbRaw) ? Number.parseInt(tmdbRaw, 10) : null;

    const descHtml = extractTag(itemXml, 'description');
    const { posterUrl, posterSource, reviewText } = parseDescription(descHtml);

    entries.push({
      id: uuidv4(),
      title: filmTitle,
      year,
      rating,
      reviewText,
      watchedDate: watchedDate || loggedDate,
      loggedDate,
      rewatch,
      tags: [],
      letterboxdUri: link,
      posterUrl,
      customPosterUrl: posterUrl,
      posterSource,
      tmdbMovieId,
      source: 'rss',
      importedAt: now,
    });
  }

  return {
    username,
    displayName,
    profileUrl: `https://letterboxd.com/${username}/`,
    entries,
    stats: {
      totalEntries: entries.length,
      withReviews: entries.filter((e) => e.reviewText.trim().length > 0).length,
      withRatings: entries.filter((e) => e.rating !== null).length,
      rewatches: entries.filter((e) => e.rewatch).length,
    },
  };
}
