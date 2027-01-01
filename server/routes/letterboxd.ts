import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { readStore, writeStore, type LetterboxdReview } from '../store.js';
import { parseLetterboxdUpload } from '../utils/letterboxdParser.js';
import { fetchLetterboxdUserRss } from '../utils/letterboxdRss.js';
import { classifyLetterboxdPosterSource } from '../utils/letterboxdProfile.js';
import {
  allEntries,
  deleteEntries,
  getEntry,
  importEntries,
  removeProfile,
  runImport,
  savePoster,
  saveProfile,
} from '../library.js';
import { RSS_NOTICE, wrap } from './library.js';
import { rateLimit } from '../utils/rateLimit.js';
import { handleCdnImageProxy, isAllowedProxyUrl } from './imageProxy.js';
import { tmdbRequest } from './tmdb.js';
import { getTmdbCredentials } from '../config.js';
import { getReqSessionId } from '../utils/session.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 10 },
});

interface ExtensionHandoffPayload {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  movieTitle: string;
  movieYear: string;
  rating: number | null;
  reviewText: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  tmdbMovieId: number | null;
  letterboxdUri: string | null;
  createdAt: number;
}

const handoffStore = new Map<string, ExtensionHandoffPayload>();

function toProxiedExternalImage(rawUrl: unknown, proxyBase = '/api/image-proxy'): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  if (
    trimmed.startsWith('/api/image-proxy') ||
    trimmed.startsWith('/api/avatar-proxy') ||
    trimmed.startsWith('/api/letterboxd/image') ||
    trimmed.startsWith('/uploads/')
  ) {
    return trimmed;
  }
  const parsed = isAllowedProxyUrl(trimmed);
  if (parsed) {
    return `${proxyBase}?url=${encodeURIComponent(parsed.toString())}`;
  }
  return null;
}

// Letterboxd blocks automated profile page requests, so FRAME no longer reads avatars from them.
router.get('/avatar', (req, res) => {
  res.json({
    ok: false,
    blocked: false,
    status: 200,
    username: String(req.query.username || ''),
    avatarUrl: null,
    proxiedAvatarUrl: null,
    displayName: null,
    reason: 'Automatic avatar lookup is not available. Upload your picture instead.',
  });
});

router.get('/reviews', wrap(async (req, res) => {
  const store = readStore(getReqSessionId(req));
  const all = await allEntries(getReqSessionId(req));
  const search = String(req.query.search || '').trim().toLowerCase();
  const hasReview = String(req.query.hasReview || '');
  const minRating = req.query.minRating ? Number(req.query.minRating) : null;
  const sort = String(req.query.sort || 'date_desc');

  let items = [...all];

  if (search) {
    items = items.filter(
      (r) =>
        r.title.toLowerCase().includes(search) ||
        r.reviewText.toLowerCase().includes(search) ||
        (r.year && String(r.year).includes(search)) ||
        r.tags.some((t) => t.toLowerCase().includes(search))
    );
  }

  if (hasReview === 'true') {
    items = items.filter((r) => r.reviewText.trim().length > 0);
  } else if (hasReview === 'false') {
    items = items.filter((r) => r.reviewText.trim().length === 0);
  }

  if (minRating !== null && !Number.isNaN(minRating)) {
    items = items.filter((r) => r.rating !== null && r.rating >= minRating);
  }

  switch (sort) {
    case 'date_asc':
      items.sort((a, b) => (a.watchedDate || a.loggedDate || '').localeCompare(b.watchedDate || b.loggedDate || ''));
      break;
    case 'rating_desc':
      items.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
      break;
    case 'rating_asc':
      items.sort((a, b) => (a.rating ?? 99) - (b.rating ?? 99));
      break;
    case 'title_asc':
      items.sort((a, b) => a.title.localeCompare(b.title));
      break;
    case 'date_desc':
    default:
      items.sort((a, b) => (b.watchedDate || b.loggedDate || '').localeCompare(a.watchedDate || a.loggedDate || ''));
      break;
  }

  res.json({
    reviews: items,
    totalCount: all.length,
    withReviewCount: all.filter((r) => r.reviewText.trim().length > 0).length,
    lastImportAt: store.settings.lastLetterboxdImportAt,
    lastImportFiles: store.settings.lastLetterboxdImportFiles,
  });
}));

router.post('/import', rateLimit(10), upload.array('files', 10), wrap(async (req, res) => {
  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    res.status(400).json({ error: 'Please upload a Letterboxd .zip export or one or more .csv files.' });
    return;
  }
  const replace = req.body?.mode === 'replace';
  const sid = getReqSessionId(req);
  const label = files.map((f) => f.originalname).join(', ').slice(0, 200);

  let outcome;
  try {
    // Parse before recording the replace, so a bad file never empties the library.
    outcome = await runImport(
      sid,
      'export',
      label,
      () => {
        const parsed = parseLetterboxdUpload(files.map((f) => ({ originalname: f.originalname, buffer: f.buffer })));
        const current = readStore(sid).settings;
        const owner = parsed.profile?.username;
        if (owner && current.letterboxdConnected && owner.toLowerCase() !== current.username.toLowerCase()) {
          throw new Error(`This export belongs to @${owner}, but you are connected as @${current.username}.`);
        }
        if (parsed.entries.length === 0) throw new Error('No films were found in those files.');
        return parsed;
      },
      { replace }
    );
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse Letterboxd export.' });
    return;
  }

  const { job, data: parsed } = outcome;
  const store = readStore(sid);
  store.settings.lastLetterboxdImportAt = new Date().toISOString();
  store.settings.lastLetterboxdImportFiles = parsed.filesProcessed;
  const profile = parsed.profile;
  if (profile?.username) {
    const name = profile.username.toLowerCase();
    if (!store.settings.letterboxdConnected) {
      store.settings.username = name;
      store.settings.displayName = profile.displayName || profile.username;
      store.settings.letterboxdConnected = true;
      store.settings.letterboxdProfileUrl = `https://letterboxd.com/${name}/`;
    }
    if (!store.settings.avatarUrl && profile.gravatarUrl) {
      store.settings.avatarUrl = await findGravatar(profile.gravatarUrl);
    }
  }
  writeStore(store, sid);
  if (store.settings.letterboxdConnected) {
    await saveProfile(sid, {
      username: store.settings.username,
      displayName: store.settings.displayName,
      bio: profile?.bio ?? null,
      avatarUrl: store.settings.avatarUrl,
    });
  }

  res.json({
    success: true,
    job,
    filesProcessed: parsed.filesProcessed,
    stats: parsed.stats,
    profileDetected: profile && { username: profile.username, displayName: profile.displayName, bio: profile.bio },
    totalStored: (await allEntries(sid)).length,
  });
}));

/** The proxied Gravatar if the export's email address has one, otherwise null. */
async function findGravatar(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return res.ok ? `/api/avatar-proxy?url=${encodeURIComponent(url)}` : null;
  } catch {
    return null;
  }
}

router.post('/reviews', wrap(async (req, res) => {
  const { title, year, rating, reviewText, watchedDate, rewatch, tags } = req.body || {};
  if (!title || typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'Movie title is required.' });
    return;
  }

  const entry: LetterboxdReview = {
    id: uuidv4(),
    title: title.trim(),
    year: year ? Number(year) : null,
    rating: rating !== undefined && rating !== null && rating !== '' ? Math.min(5, Math.max(0.5, Number(rating))) : null,
    reviewText: typeof reviewText === 'string' ? reviewText.trim() : '',
    watchedDate: watchedDate || new Date().toISOString().slice(0, 10),
    loggedDate: new Date().toISOString().slice(0, 10),
    rewatch: Boolean(rewatch),
    tags: Array.isArray(tags) ? tags.map(String) : [],
    letterboxdUri: null,
    source: 'manual',
    importedAt: new Date().toISOString(),
  };

  await importEntries(getReqSessionId(req), [entry]);
  res.status(201).json({ review: entry });
}));

router.delete('/reviews/:id', wrap(async (req, res) => {
  if (!(await deleteEntries(getReqSessionId(req), String(req.params.id)))) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }
  res.json({ success: true });
}));

router.delete('/reviews', wrap(async (req, res) => {
  const sid = getReqSessionId(req);
  await deleteEntries(sid);
  const store = readStore(sid);
  store.settings.lastLetterboxdImportAt = null;
  store.settings.lastLetterboxdImportFiles = [];
  writeStore(store, sid);
  res.json({ success: true });
}));

// Manual poster override for any specific review card
router.put('/reviews/:id/poster', wrap(async (req, res) => {
  const sid = getReqSessionId(req);
  const review = await getEntry(sid, String(req.params.id));
  if (!review) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }

  const rawPoster = req.body?.posterUrl;
  if (rawPoster === null || rawPoster === '') {
    review.customPosterUrl = null;
    review.posterUrl = review.tmdbPosterUrl || null;
    review.posterSource = review.tmdbPosterUrl ? 'tmdb' : null;
  } else if (typeof rawPoster === 'string') {
    const proxied = toProxiedExternalImage(rawPoster, '/api/image-proxy');
    if (!proxied) {
      res.status(400).json({ error: 'Invalid poster URL. Upload an image or use an allowed CDN URL.' });
      return;
    }
    review.customPosterUrl = proxied;
    review.posterUrl = proxied;
    review.posterSource = 'manual';
  }

  await savePoster(sid, review);
  res.json({ review });
}));

// Batch-enrich missing movie posters & TMDB IDs from TMDB
router.post('/enrich-posters', wrap(async (req, res) => {
  const creds = getTmdbCredentials();
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).slice(0, 12) : [];
  if (ids.length === 0) {
    res.json({ updated: {} });
    return;
  }

  const sid = getReqSessionId(req);
  const updated: Record<
    string,
    {
      posterUrl: string | null;
      customPosterUrl: string | null;
      tmdbPosterUrl: string | null;
      posterSource: string | null;
      tmdbMovieId: number | null;
    }
  > = {};

  await Promise.all(
    ids.map(async (id: string) => {
      const review = await getEntry(sid, id);
      if (!review || review.customPosterUrl || review.posterUrl) return;

      if (!creds.configured) return;
      try {
        const search = await tmdbRequest<{
          results?: Array<{ id: number; poster_path?: string | null }>;
        }>('/search/movie', {
          query: review.title,
          year: review.year ?? undefined,
          include_adult: 'false',
          language: 'en-US',
        });
        let hit = search.results?.[0];
        if (!hit && review.year) {
          const fallback = await tmdbRequest<{
            results?: Array<{ id: number; poster_path?: string | null }>;
          }>('/search/movie', {
            query: review.title,
            include_adult: 'false',
            language: 'en-US',
          });
          hit = fallback.results?.[0];
        }
        if (hit) {
          const tmdbPoster = hit.poster_path
            ? `/api/tmdb/image?path=${encodeURIComponent(hit.poster_path)}&size=w342`
            : null;
          review.tmdbMovieId = hit.id;
          if (tmdbPoster) {
            review.tmdbPosterUrl = tmdbPoster;
            if (!review.customPosterUrl) {
              review.posterUrl = tmdbPoster;
              review.posterSource = 'tmdb';
            }
          }
          updated[id] = {
            posterUrl: review.customPosterUrl || review.posterUrl || null,
            customPosterUrl: review.customPosterUrl || null,
            tmdbPosterUrl: review.tmdbPosterUrl || null,
            posterSource: review.posterSource || null,
            tmdbMovieId: hit.id,
          };
          await savePoster(sid, review);
        }
      } catch {
        // skip individual failures silently
      }
    })
  );

  res.json({ updated });
}));

// Fetch recent public diary logs & reviews from Letterboxd's official public RSS feed
router.post('/fetch-user', rateLimit(15), wrap(async (req, res) => {
  const rawUsername = String(req.body?.username || '').trim();
  const replace = req.body?.mode === 'replace';
  if (!rawUsername) {
    res.status(400).json({ error: 'Please enter your Letterboxd username.' });
    return;
  }

  const sid = getReqSessionId(req);
  let outcome;
  try {
    const feed = await fetchLetterboxdUserRss(rawUsername);
    const current = readStore(sid).settings;
    // Another account's films are never mixed into this library.
    const switching = current.letterboxdConnected && current.username.toLowerCase() !== feed.username;
    outcome = await runImport(sid, 'rss', feed.username, () => ({ ...feed, warnings: [RSS_NOTICE] }), {
      replace: replace || switching,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to fetch Letterboxd account.' });
    return;
  }

  const { job, data: result } = outcome;
  const store = readStore(sid);
  if (store.settings.username !== result.username) store.settings.avatarUrl = null;
  store.settings.username = result.username;
  store.settings.displayName = result.displayName;
  store.settings.letterboxdConnected = true;
  store.settings.letterboxdProfileUrl = result.profileUrl;
  const manual = toProxiedExternalImage(req.body?.avatarUrl, '/api/avatar-proxy');
  if (manual) store.settings.avatarUrl = manual;
  store.settings.lastLetterboxdImportAt = new Date().toISOString();
  store.settings.lastLetterboxdImportFiles = [`RSS (@${result.username})`];
  writeStore(store, sid);
  await saveProfile(sid, {
    username: result.username,
    displayName: result.displayName,
    bio: null,
    avatarUrl: store.settings.avatarUrl,
  });

  res.json({
    success: true,
    job,
    username: result.username,
    displayName: result.displayName,
    profileUrl: result.profileUrl,
    settings: store.settings,
    stats: result.stats,
    totalStored: (await allEntries(sid)).length,
  });
}));

// Disconnect / sign out of current Letterboxd account
router.post('/disconnect', wrap(async (req, res) => {
  const clearReviews = req.body?.clearReviews !== false;
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  store.settings.letterboxdConnected = false;
  store.settings.letterboxdProfileUrl = null;
  store.settings.username = 'cinephile';
  store.settings.displayName = 'Film Critic';
  store.settings.avatarUrl = null;
  await removeProfile(sid);
  if (clearReviews) {
    await deleteEntries(sid);
    store.settings.lastLetterboxdImportAt = null;
    store.settings.lastLetterboxdImportFiles = [];
  }
  writeStore(store, sid);
  res.json({ success: true, settings: store.settings });
}));

// Receive profile + exact film/poster/backdrop/review directly from the FRAME Chrome Extension
router.post('/extension-handoff', wrap(async (req, res) => {
  const body = req.body || {};
  const mode = body.mode === 'profile' ? 'profile' : 'story';

  const rawUser = typeof body.username === 'string' ? body.username.trim().replace(/^@+/, '') : '';
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const avatarUrl = toProxiedExternalImage(body.avatarUrl, '/api/avatar-proxy');
  const rawPosterStr = typeof body.posterUrl === 'string' ? body.posterUrl : '';
  const posterUrl = toProxiedExternalImage(body.posterUrl, '/api/image-proxy');
  const posterSource = rawPosterStr ? classifyLetterboxdPosterSource(rawPosterStr) : null;
  const backdropUrl = toProxiedExternalImage(body.backdropUrl, '/api/image-proxy');

  const sid = getReqSessionId(req);
  const store = readStore(sid);
  if (rawUser) {
    store.settings.username = rawUser.toLowerCase();
    store.settings.displayName = displayName || rawUser;
    store.settings.letterboxdConnected = true;
    store.settings.letterboxdProfileUrl = `https://letterboxd.com/${rawUser.toLowerCase()}/`;
  }
  if (avatarUrl) {
    store.settings.avatarUrl = avatarUrl;
  }

  // Also save/update the review in local library when film info is provided
  const movieTitle = typeof body.movieTitle === 'string' ? body.movieTitle.trim() : '';
  const movieYear = body.movieYear ? String(body.movieYear).trim() : '';
  const rating =
    body.rating !== null && body.rating !== undefined && !Number.isNaN(Number(body.rating))
      ? Math.min(5, Math.max(0.5, Math.round(Number(body.rating) * 2) / 2))
      : null;
  const reviewText = typeof body.reviewText === 'string' ? body.reviewText.trim() : '';
  const tmdbMovieId =
    body.tmdbMovieId && Number.isInteger(Number(body.tmdbMovieId))
      ? Number(body.tmdbMovieId)
      : null;
  const letterboxdUri = typeof body.letterboxdUri === 'string' ? body.letterboxdUri.trim() : null;

  if (rawUser) {
    await saveProfile(sid, {
      username: store.settings.username,
      displayName: store.settings.displayName,
      bio: null,
      avatarUrl: store.settings.avatarUrl,
    });
  }

  if (mode === 'story' && movieTitle) {
    const today = new Date().toISOString().slice(0, 10);
    await importEntries(sid, [
      {
        id: uuidv4(),
        title: movieTitle,
        year: movieYear && /^\d{4}$/.test(movieYear) ? Number(movieYear) : null,
        rating,
        reviewText,
        watchedDate: today,
        loggedDate: today,
        rewatch: false,
        tags: [],
        letterboxdUri,
        posterUrl,
        customPosterUrl: posterUrl,
        posterSource: posterUrl ? posterSource || 'letterboxd-custom' : null,
        tmdbMovieId,
        source: 'rss',
        importedAt: new Date().toISOString(),
      },
    ]);
  }

  writeStore(store, sid);

  if (mode === 'profile' || !movieTitle) {
    res.json({
      success: true,
      mode: 'profile',
      redirectPath: '/dashboard',
      settings: store.settings,
    });
    return;
  }

  // Prune old handoffs > 30 mins
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [k, v] of handoffStore.entries()) {
    if (v.createdAt < cutoff) handoffStore.delete(k);
  }

  const id = uuidv4();
  const payload: ExtensionHandoffPayload = {
    id,
    username: store.settings.username,
    displayName: store.settings.displayName,
    avatarUrl: store.settings.avatarUrl,
    movieTitle,
    movieYear,
    rating,
    reviewText,
    posterUrl,
    backdropUrl,
    tmdbMovieId,
    letterboxdUri,
    createdAt: Date.now(),
  };
  handoffStore.set(id, payload);

  res.json({
    success: true,
    mode: 'story',
    handoffId: id,
    redirectPath: `/editor?handoff=${id}`,
    settings: store.settings,
  });
}));

router.get('/extension-handoff/:id', (req, res) => {
  const payload = handoffStore.get(req.params.id);
  if (!payload) {
    res.status(404).json({ error: 'Handoff expired or not found.' });
    return;
  }
  res.json({ handoff: payload });
});

// Backwards-compatible alias for /api/image-proxy
router.get('/image', handleCdnImageProxy);

export default router;
