import { Router } from 'express';
import {
  clearLocalTmdbCredential,
  getTmdbCredentials,
  isTmdbConfigLocked,
  saveTmdbCredential,
} from '../config.js';
import { readStore, writeStore } from '../store.js';
import { getReqSessionId } from '../utils/session.js';
import { tmdbRequest } from './tmdb.js';
import { getProfile, libraryStats } from '../library.js';
import { wrap } from './library.js';

const router = Router();

router.get('/', wrap(async (req, res) => {
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  const profile = await getProfile(sid);
  // The database outlives the settings file across redeploys.
  if (profile && !store.settings.letterboxdConnected) {
    Object.assign(store.settings, {
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      letterboxdConnected: true,
      letterboxdProfileUrl: `https://letterboxd.com/${profile.username}/`,
    });
    writeStore(store, sid);
  }
  const library = await libraryStats(sid);
  const tmdb = getTmdbCredentials();
  res.json({
    settings: store.settings,
    stats: {
      reviewsCount: library.entries,
      writtenReviewsCount: library.reviews,
      designsCount: store.designs.length,
    },
    tmdb: {
      configured: tmdb.configured,
      locked: tmdb.locked,
      authMode: tmdb.authMode,
      source: tmdb.source,
      maskedHint: tmdb.maskedHint,
    },
  });
}));

router.put('/', (req, res) => {
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  const body = req.body || {};

  if (typeof body.username === 'string') {
    store.settings.username = body.username.trim().replace(/^@+/, '') || 'cinephile';
  }
  if (typeof body.displayName === 'string') {
    store.settings.displayName = body.displayName.trim() || store.settings.username;
  }
  if (body.avatarUrl === null || typeof body.avatarUrl === 'string') {
    store.settings.avatarUrl = body.avatarUrl;
  }
  if (typeof body.defaultTemplateId === 'string') {
    store.settings.defaultTemplateId = body.defaultTemplateId;
  }
  if (typeof body.defaultStarColor === 'string') {
    store.settings.defaultStarColor = body.defaultStarColor;
  }
  if (typeof body.defaultShowBranding === 'boolean') {
    store.settings.defaultShowBranding = body.defaultShowBranding;
  }
  if (typeof body.snapToGuides === 'boolean') {
    store.settings.snapToGuides = body.snapToGuides;
  }
  if (typeof body.showSafeZones === 'boolean') {
    store.settings.showSafeZones = body.showSafeZones;
  }

  writeStore(store, sid);
  res.json({ settings: store.settings });
});

// Validate a TMDB credential on the backend and save it securely to .env.local (never returned to frontend)
router.put('/tmdb', async (req, res) => {
  if (isTmdbConfigLocked()) {
    res.status(403).json({ error: 'TMDB API credentials are managed by the server administrator.' });
    return;
  }
  const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
  if (!credential) {
    res.status(400).json({ error: 'Please enter a TMDB API Key or Read Access Token.' });
    return;
  }

  try {
    await tmdbRequest('/configuration', {}, credential);
    const saved = saveTmdbCredential(credential);
    res.json({
      success: true,
      tmdb: {
        configured: true,
        locked: false,
        authMode: saved.mode,
        source: 'env_local',
        maskedHint: saved.maskedHint,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid TMDB credentials.';
    res.status(401).json({ error: `Could not verify TMDB credentials: ${message}` });
  }
});

router.delete('/tmdb', (_req, res) => {
  if (isTmdbConfigLocked()) {
    res.status(403).json({ error: 'TMDB API credentials are managed by the server administrator.' });
    return;
  }
  clearLocalTmdbCredential();
  const tmdb = getTmdbCredentials();
  res.json({
    success: true,
    tmdb: {
      configured: tmdb.configured,
      locked: tmdb.locked,
      authMode: tmdb.authMode,
      source: tmdb.source,
      maskedHint: tmdb.maskedHint,
    },
  });
});

export default router;
