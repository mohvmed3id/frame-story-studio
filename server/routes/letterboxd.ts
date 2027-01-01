import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { readStore, writeStore, type LetterboxdReview } from '../store.js';
import { parseLetterboxdUpload } from '../utils/letterboxdParser.js';
import { fetchLetterboxdUserRss } from '../utils/letterboxdRss.js';
import {
  classifyLetterboxdPosterSource,
  fetchLetterboxdAvatar,
  fetchLetterboxdPagePoster,
} from '../utils/letterboxdProfile.js';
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

// Fetch user's real Letterboxd profile avatar (gracefully handles 403/429/Cloudflare)
router.get('/avatar', async (req, res) => {
  const rawUsername = String(req.query.username || '').trim();
  if (!rawUsername) {
    res.status(400).json({ ok: false, error: 'Query parameter "username" is required.' });
    return;
  }

  try {
    const result = await fetchLetterboxdAvatar(rawUsername);
    if (result.ok && result.proxiedAvatarUrl && req.query.save === 'true') {
      const sid = getReqSessionId(req);
      const store = readStore(sid);
      store.settings.avatarUrl = result.proxiedAvatarUrl;
      if (result.displayName && store.settings.displayName === store.settings.username) {
        store.settings.displayName = result.displayName;
      }
      writeStore(store, sid);
    }
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid username.';
    res.status(400).json({ ok: false, blocked: false, avatarUrl: null, proxiedAvatarUrl: null, error: message });
  }
});

router.get('/reviews', (req, res) => {
  const store = readStore(getReqSessionId(req));
  const search = String(req.query.search || '').trim().toLowerCase();
  const hasReview = String(req.query.hasReview || '');
  const minRating = req.query.minRating ? Number(req.query.minRating) : null;
  const sort = String(req.query.sort || 'date_desc');

  let items = [...store.reviews];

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
    totalCount: store.reviews.length,
    withReviewCount: store.reviews.filter((r) => r.reviewText.trim().length > 0).length,
    lastImportAt: store.settings.lastLetterboxdImportAt,
    lastImportFiles: store.settings.lastLetterboxdImportFiles,
  });
});

router.post('/import', upload.array('files', 10), (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Please upload a Letterboxd .zip export or one or more .csv files.' });
      return;
    }

    const mode = String(req.body?.mode || 'merge'); // 'replace' | 'merge'
    const parsed = parseLetterboxdUpload(
      files.map((f) => ({ originalname: f.originalname, buffer: f.buffer }))
    );

    const sid = getReqSessionId(req);
    const store = readStore(sid);

    if (mode === 'replace') {
      store.reviews = parsed.entries;
    } else {
      // Merge while deduplicating identical title+year+date+review
      const existingKeys = new Set(
        store.reviews.map(
          (r) =>
            `${r.title.toLowerCase()}::${r.year ?? ''}::${r.watchedDate ?? ''}::${r.reviewText.slice(0, 60)}`
        )
      );
      const newOnes = parsed.entries.filter((e) => {
        const key = `${e.title.toLowerCase()}::${e.year ?? ''}::${e.watchedDate ?? ''}::${e.reviewText.slice(0, 60)}`;
        return !existingKeys.has(key);
      });
      store.reviews = [...newOnes, ...store.reviews];
    }

    store.settings.lastLetterboxdImportAt = new Date().toISOString();
    store.settings.lastLetterboxdImportFiles = parsed.filesProcessed;

    if (parsed.profile) {
      if (parsed.profile.username && store.settings.username === 'cinephile') {
        store.settings.username = parsed.profile.username;
      }
      if (parsed.profile.displayName && store.settings.displayName === 'Film Critic') {
        store.settings.displayName = parsed.profile.displayName;
      }
    }

    writeStore(store, sid);

    res.json({
      success: true,
      filesProcessed: parsed.filesProcessed,
      stats: parsed.stats,
      profileDetected: parsed.profile,
      totalStored: store.reviews.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to parse Letterboxd export.';
    res.status(400).json({ error: message });
  }
});

router.post('/reviews', (req, res) => {
  const { title, year, rating, reviewText, watchedDate, rewatch, tags } = req.body || {};
  if (!title || typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'Movie title is required.' });
    return;
  }

  const sid = getReqSessionId(req);
  const store = readStore(sid);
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

  store.reviews.unshift(entry);
  writeStore(store, sid);
  res.status(201).json({ review: entry });
});

router.delete('/reviews/:id', (req, res) => {
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  const before = store.reviews.length;
  store.reviews = store.reviews.filter((r) => r.id !== req.params.id);
  if (store.reviews.length === before) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }
  writeStore(store, sid);
  res.json({ success: true });
});

router.delete('/reviews', (req, res) => {
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  store.reviews = [];
  store.settings.lastLetterboxdImportAt = null;
  store.settings.lastLetterboxdImportFiles = [];
  writeStore(store, sid);
  res.json({ success: true });
});

// Manual poster override for any specific review card
router.put('/reviews/:id/poster', (req, res) => {
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  const review = store.reviews.find((r) => r.id === req.params.id);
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

  writeStore(store, sid);
  res.json({ review });
});

// Batch-enrich missing movie posters & TMDB IDs (checks Letterboxd page for custom poster first, then falls back to TMDB)
router.post('/enrich-posters', async (req, res) => {
  const creds = getTmdbCredentials();
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).slice(0, 12) : [];
  if (ids.length === 0) {
    res.json({ updated: {} });
    return;
  }

  const sid = getReqSessionId(req);
  const store = readStore(sid);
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
  let changed = false;
  let letterboxdBlocked = false;

  await Promise.all(
    ids.map(async (id: string) => {
      const review = store.reviews.find((r) => r.id === id);
      if (!review || review.customPosterUrl || review.posterUrl) return;

      // 1. Inspect Letterboxd review/film page first for user's rendered/custom poster (if not Cloudflare-blocked)
      if (!letterboxdBlocked && review.letterboxdUri) {
        const lbRes = await fetchLetterboxdPagePoster(review.letterboxdUri);
        if (lbRes.blocked) {
          letterboxdBlocked = true;
        } else if (lbRes.ok && lbRes.proxiedPosterUrl) {
          review.customPosterUrl = lbRes.proxiedPosterUrl;
          review.posterUrl = lbRes.proxiedPosterUrl;
          review.posterSource = lbRes.posterSource || 'letterboxd';
          updated[id] = {
            posterUrl: review.posterUrl,
            customPosterUrl: review.customPosterUrl,
            tmdbPosterUrl: review.tmdbPosterUrl || null,
            posterSource: review.posterSource,
            tmdbMovieId: review.tmdbMovieId || null,
          };
          changed = true;
          return;
        }
      }

      // 2. Clean fallback to TMDB metadata poster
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
          changed = true;
        }
      } catch {
        // skip individual failures silently
      }
    })
  );

  if (changed) {
    writeStore(store, sid);
  }

  res.json({ updated });
});

// Fetch recent public diary logs & reviews from Letterboxd's official public RSS feed
router.post('/fetch-user', async (req, res) => {
  try {
    const rawUsername = String(req.body?.username || '').trim();
    const mode = String(req.body?.mode || 'merge'); // 'replace' | 'merge'
    if (!rawUsername) {
      res.status(400).json({ error: 'Please enter your Letterboxd username.' });
      return;
    }

    const [result, avatarLookup] = await Promise.all([
      fetchLetterboxdUserRss(rawUsername),
      fetchLetterboxdAvatar(rawUsername),
    ]);
    const sid = getReqSessionId(req);
    const store = readStore(sid);

    if (mode === 'replace') {
      store.reviews = result.entries;
    } else {
      const existingByKey = new Map<string, number>();
      store.reviews.forEach((r, idx) => {
        const key = `${r.title.toLowerCase()}::${r.year ?? ''}::${r.watchedDate ?? ''}`;
        existingByKey.set(key, idx);
      });

      const toPrepend: LetterboxdReview[] = [];
      for (const item of result.entries) {
        const key = `${item.title.toLowerCase()}::${item.year ?? ''}::${item.watchedDate ?? ''}`;
        const existingIdx = existingByKey.get(key);
        if (existingIdx !== undefined) {
          const existing = store.reviews[existingIdx];
          if (item.customPosterUrl && existing.posterSource !== 'manual') {
            existing.customPosterUrl = item.customPosterUrl;
            existing.posterUrl = item.customPosterUrl;
            existing.posterSource = item.posterSource || 'letterboxd';
          }
          if (!existing.tmdbMovieId && item.tmdbMovieId) existing.tmdbMovieId = item.tmdbMovieId;
          if (!existing.reviewText && item.reviewText) existing.reviewText = item.reviewText;
          if (existing.rating === null && item.rating !== null) existing.rating = item.rating;
        } else {
          toPrepend.push(item);
        }
      }
      store.reviews = [...toPrepend, ...store.reviews];
    }

    store.settings.username = result.username;
    if (result.displayName) {
      store.settings.displayName = result.displayName;
    } else if (avatarLookup.displayName) {
      store.settings.displayName = avatarLookup.displayName;
    }
    store.settings.letterboxdConnected = true;
    store.settings.letterboxdProfileUrl = result.profileUrl;
    if (typeof req.body?.avatarUrl === 'string' && req.body.avatarUrl.trim()) {
      const proxiedManual = toProxiedExternalImage(req.body.avatarUrl, '/api/avatar-proxy');
      if (proxiedManual) {
        store.settings.avatarUrl = proxiedManual;
      }
    } else if (
      avatarLookup.ok &&
      avatarLookup.proxiedAvatarUrl &&
      !store.settings.avatarUrl?.startsWith('/uploads/')
    ) {
      store.settings.avatarUrl = avatarLookup.proxiedAvatarUrl;
    }
    store.settings.lastLetterboxdImportAt = new Date().toISOString();
    store.settings.lastLetterboxdImportFiles = [`RSS (@${result.username})`];

    writeStore(store, sid);

    res.json({
      success: true,
      username: result.username,
      displayName: store.settings.displayName,
      profileUrl: result.profileUrl,
      avatarLookup: {
        ok: avatarLookup.ok,
        blocked: avatarLookup.blocked,
        reason: avatarLookup.reason,
      },
      settings: store.settings,
      stats: result.stats,
      totalStored: store.reviews.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch Letterboxd account.';
    res.status(400).json({ error: message });
  }
});

// Disconnect / sign out of current Letterboxd account
router.post('/disconnect', (req, res) => {
  const clearReviews = req.body?.clearReviews !== false;
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  store.settings.letterboxdConnected = false;
  store.settings.letterboxdProfileUrl = null;
  store.settings.username = 'cinephile';
  store.settings.displayName = 'Film Critic';
  store.settings.avatarUrl = null;
  if (clearReviews) {
    store.reviews = [];
    store.settings.lastLetterboxdImportAt = null;
    store.settings.lastLetterboxdImportFiles = [];
  }
  writeStore(store, sid);
  res.json({ success: true, settings: store.settings });
});

// Receive profile + exact film/poster/backdrop/review directly from the FRAME Chrome Extension
router.post('/extension-handoff', (req, res) => {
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

  if (mode === 'story' && movieTitle) {
    const existingIdx = store.reviews.findIndex(
      (r) =>
        r.title.toLowerCase() === movieTitle.toLowerCase() &&
        String(r.year ?? '') === movieYear
    );
    if (existingIdx >= 0) {
      if (posterUrl) {
        store.reviews[existingIdx].customPosterUrl = posterUrl;
        store.reviews[existingIdx].posterUrl = posterUrl;
        store.reviews[existingIdx].posterSource = posterSource || 'letterboxd-custom';
      }
      if (tmdbMovieId) store.reviews[existingIdx].tmdbMovieId = tmdbMovieId;
      if (rating !== null) store.reviews[existingIdx].rating = rating;
      if (reviewText) store.reviews[existingIdx].reviewText = reviewText;
    } else {
      store.reviews.unshift({
        id: uuidv4(),
        title: movieTitle,
        year: movieYear && /^\d{4}$/.test(movieYear) ? Number(movieYear) : null,
        rating,
        reviewText,
        watchedDate: new Date().toISOString().slice(0, 10),
        loggedDate: new Date().toISOString().slice(0, 10),
        rewatch: false,
        tags: [],
        letterboxdUri,
        posterUrl,
        customPosterUrl: posterUrl,
        posterSource: posterUrl ? posterSource || 'letterboxd-custom' : null,
        tmdbMovieId,
        source: 'rss',
        importedAt: new Date().toISOString(),
      });
    }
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
});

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
