import { Router } from 'express';
import { getTmdbCredentials } from '../config.js';

const router = Router();
const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const ALLOWED_IMAGE_SIZES = new Set(['w185', 'w300', 'w342', 'w500', 'w780', 'w1280', 'original']);
const SAFE_IMAGE_PATH_RE = /^\/[a-zA-Z0-9._-]+$/;

export async function tmdbRequest<T>(
  endpoint: string,
  queryParams: Record<string, string | number | undefined> = {},
  overrideCredential?: string
): Promise<T> {
  const creds = getTmdbCredentials();
  const url = new URL(`${TMDB_API_BASE}${endpoint}`);

  for (const [k, v] of Object.entries(queryParams)) {
    if (v !== undefined && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (overrideCredential) {
    const trimmed = overrideCredential.trim();
    if (trimmed.startsWith('eyJ') || trimmed.length > 60) {
      headers.Authorization = `Bearer ${trimmed}`;
    } else {
      url.searchParams.set('api_key', trimmed);
    }
  } else if (creds.authMode === 'bearer') {
    headers.Authorization = `Bearer ${creds.readAccessToken}`;
  } else if (creds.authMode === 'api_key') {
    url.searchParams.set('api_key', creds.apiKey);
  } else {
    const err = new Error('TMDB API credentials are not configured on the backend.');
    (err as Error & { code?: string; status?: number }).code = 'TMDB_NOT_CONFIGURED';
    (err as Error & { code?: string; status?: number }).status = 503;
    throw err;
  }

  const response = await fetch(url.toString(), { headers });
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = (await response.json()) as { status_message?: string };
      if (body.status_message) detail = body.status_message;
    } catch {
      // ignore json parse error
    }
    const err = new Error(`TMDB API error (${response.status}): ${detail}`);
    (err as Error & { status?: number }).status = response.status === 401 ? 401 : 502;
    throw err;
  }

  return (await response.json()) as T;
}

function toProxyUrl(imagePath: string | null | undefined, size: string): string | null {
  if (!imagePath || !SAFE_IMAGE_PATH_RE.test(imagePath)) return null;
  return `/api/tmdb/image?path=${encodeURIComponent(imagePath)}&size=${size}`;
}

router.get('/status', (_req, res) => {
  const creds = getTmdbCredentials();
  res.json({
    configured: creds.configured,
    locked: creds.locked,
    authMode: creds.authMode,
    source: creds.source,
    maskedHint: creds.maskedHint,
  });
});

interface TmdbSearchItem {
  id: number;
  title: string;
  original_title?: string;
  release_date?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
}

interface TmdbListResponse {
  page: number;
  total_pages: number;
  total_results: number;
  results: TmdbSearchItem[];
}

function mapMovieSummary(m: TmdbSearchItem) {
  return {
    id: m.id,
    title: m.title,
    originalTitle: m.original_title || m.title,
    releaseDate: m.release_date || null,
    releaseYear: m.release_date ? m.release_date.slice(0, 4) : '',
    overview: m.overview || '',
    posterPath: m.poster_path || null,
    posterUrl: toProxyUrl(m.poster_path, 'w500'),
    backdropPath: m.backdrop_path || null,
    backdropUrl: toProxyUrl(m.backdrop_path, 'w1280'),
    voteAverage: m.vote_average ? Math.round(m.vote_average * 10) / 10 : null,
    voteCount: m.vote_count || 0,
  };
}

router.get('/search', async (req, res) => {
  try {
    const query = String(req.query.query || '').trim();
    const year = req.query.year ? String(req.query.year).trim() : undefined;
    const page = Number(req.query.page || 1);

    if (!query) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }

    const data = await tmdbRequest<TmdbListResponse>('/search/movie', {
      query,
      year,
      page,
      include_adult: 'false',
      language: 'en-US',
    });

    res.json({
      page: data.page,
      totalPages: data.total_pages,
      totalResults: data.total_results,
      results: (data.results || []).map(mapMovieSummary),
    });
  } catch (err) {
    const e = err as Error & { code?: string; status?: number };
    res.status(e.status || 500).json({ error: e.message, code: e.code || 'TMDB_ERROR' });
  }
});

router.get('/trending', async (_req, res) => {
  try {
    const data = await tmdbRequest<TmdbListResponse>('/trending/movie/week', {
      language: 'en-US',
    });
    res.json({
      results: (data.results || []).slice(0, 12).map(mapMovieSummary),
    });
  } catch (err) {
    const e = err as Error & { code?: string; status?: number };
    res.status(e.status || 500).json({ error: e.message, code: e.code || 'TMDB_ERROR' });
  }
});

interface TmdbDetailResponse {
  id: number;
  title: string;
  original_title?: string;
  release_date?: string;
  overview?: string;
  tagline?: string;
  runtime?: number | null;
  status?: string;
  budget?: number;
  revenue?: number;
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genres?: Array<{ id: number; name: string }>;
  production_companies?: Array<{
    id: number;
    name: string;
    origin_country?: string;
    logo_path?: string | null;
  }>;
  production_countries?: Array<{ iso_3166_1: string; name: string }>;
  spoken_languages?: Array<{ english_name: string; name: string }>;
  credits?: {
    cast?: Array<{
      id: number;
      name: string;
      character?: string;
      profile_path?: string | null;
      order?: number;
    }>;
    crew?: Array<{
      id: number;
      name: string;
      job?: string;
      department?: string;
      profile_path?: string | null;
    }>;
  };
  images?: {
    posters?: Array<{
      file_path: string;
      iso_639_1: string | null;
      width: number;
      height: number;
      vote_average: number;
    }>;
    backdrops?: Array<{
      file_path: string;
      iso_639_1: string | null;
      width: number;
      height: number;
      vote_average: number;
    }>;
  };
}

router.get('/movie/:id', async (req, res) => {
  try {
    const movieId = Number(req.params.id);
    if (!Number.isInteger(movieId) || movieId <= 0) {
      res.status(400).json({ error: 'Invalid TMDB movie ID.' });
      return;
    }

    const data = await tmdbRequest<TmdbDetailResponse>(`/movie/${movieId}`, {
      append_to_response: 'credits,images',
    });

    const directors = (data.credits?.crew || [])
      .filter((c) => c.job === 'Director')
      .map((d) => ({
        id: d.id,
        name: d.name,
        profileUrl: toProxyUrl(d.profile_path, 'w185'),
      }));

    const writers = (data.credits?.crew || [])
      .filter((c) => c.department === 'Writing' || c.job === 'Screenplay' || c.job === 'Writer')
      .slice(0, 4)
      .map((w) => ({ id: w.id, name: w.name, job: w.job || 'Writer' }));

    const cast = (data.credits?.cast || []).slice(0, 12).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character || '',
      profileUrl: toProxyUrl(c.profile_path, 'w185'),
    }));

    const rawPosters = data.images?.posters || [];
    const sortedPosters = [...rawPosters].sort((a, b) => {
      const rank = (lang: string | null) => (lang === 'en' ? 2 : lang === null ? 1 : 0);
      const rDiff = rank(b.iso_639_1) - rank(a.iso_639_1);
      if (rDiff !== 0) return rDiff;
      return b.vote_average - a.vote_average;
    });

    const posterMap = new Map<string, string | null>();
    if (data.poster_path) posterMap.set(data.poster_path, 'en');
    for (const p of sortedPosters) {
      if (posterMap.size >= 200) break;
      if (!posterMap.has(p.file_path)) {
        posterMap.set(p.file_path, p.iso_639_1 || null);
      }
    }

    const rawBackdrops = data.images?.backdrops || [];
    // Prefer textless (null language) backdrops first for clean cinematic backgrounds
    const sortedBackdrops = [...rawBackdrops].sort((a, b) => {
      const aClean = a.iso_639_1 === null ? 1 : 0;
      const bClean = b.iso_639_1 === null ? 1 : 0;
      if (aClean !== bClean) return bClean - aClean;
      return b.vote_average - a.vote_average;
    });

    const backdropMap = new Map<string, string | null>();
    if (data.backdrop_path) backdropMap.set(data.backdrop_path, null);
    for (const b of sortedBackdrops) {
      if (backdropMap.size >= 120) break;
      if (!backdropMap.has(b.file_path)) {
        backdropMap.set(b.file_path, b.iso_639_1 || null);
      }
    }

    res.json({
      id: data.id,
      title: data.title,
      originalTitle: data.original_title || data.title,
      releaseDate: data.release_date || null,
      releaseYear: data.release_date ? data.release_date.slice(0, 4) : '',
      overview: data.overview || '',
      tagline: data.tagline || '',
      runtime: data.runtime || null,
      status: data.status || '',
      voteAverage: data.vote_average ? Math.round(data.vote_average * 10) / 10 : null,
      voteCount: data.vote_count || 0,
      genres: (data.genres || []).map((g) => g.name),
      posterPath: data.poster_path || null,
      posterUrl: toProxyUrl(data.poster_path, 'w780'),
      backdropPath: data.backdrop_path || null,
      backdropUrl: toProxyUrl(data.backdrop_path, 'w1280'),
      directors,
      writers,
      cast,
      productionCompanies: (data.production_companies || []).map((pc) => ({
        id: pc.id,
        name: pc.name,
        originCountry: pc.origin_country || '',
      })),
      productionCountries: (data.production_countries || []).map((c) => c.name),
      posters: Array.from(posterMap.entries()).map(([fp, lang]) => ({
        filePath: fp,
        lang,
        thumbUrl: toProxyUrl(fp, 'w342'),
        fullUrl: toProxyUrl(fp, 'w780'),
      })),
      backdrops: Array.from(backdropMap.entries()).map(([fp, lang]) => ({
        filePath: fp,
        lang,
        thumbUrl: toProxyUrl(fp, 'w500'),
        fullUrl: toProxyUrl(fp, 'w1280'),
      })),
    });
  } catch (err) {
    const e = err as Error & { code?: string; status?: number };
    res.status(e.status || 500).json({ error: e.message, code: e.code || 'TMDB_ERROR' });
  }
});

// CORS-safe TMDB image proxy so Fabric.js canvas exports 1080x1920 PNG without tainting
router.get('/image', async (req, res) => {
  try {
    const imagePath = String(req.query.path || '');
    const size = String(req.query.size || 'w780');

    if (!SAFE_IMAGE_PATH_RE.test(imagePath) || !ALLOWED_IMAGE_SIZES.has(size)) {
      res.status(400).json({ error: 'Invalid image path or size.' });
      return;
    }

    const upstream = await fetch(`https://image.tmdb.org/t/p/${size}${imagePath}`);
    if (!upstream.ok) {
      res.status(upstream.status).send('Image unavailable');
      return;
    }

    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const arrayBuffer = await upstream.arrayBuffer();

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(Buffer.from(arrayBuffer));
  } catch {
    res.status(502).send('Failed to fetch TMDB image');
  }
});

export default router;
