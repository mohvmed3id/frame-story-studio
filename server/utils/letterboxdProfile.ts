import { normalizeLetterboxdUsername } from './letterboxdRss.js';

export interface AvatarLookupResult {
  ok: boolean;
  blocked: boolean;
  status: number;
  username: string;
  avatarUrl: string | null;
  proxiedAvatarUrl: string | null;
  displayName: string | null;
  reason?: string;
}

export interface ReviewPosterLookupResult {
  ok: boolean;
  blocked: boolean;
  posterUrl: string | null;
  proxiedPosterUrl: string | null;
  posterSource: 'letterboxd-custom' | 'letterboxd' | null;
}

const STANDARD_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const avatarCache = new Map<string, CacheEntry<AvatarLookupResult>>();
const reviewPosterCache = new Map<string, CacheEntry<ReviewPosterLookupResult>>();

export function normalizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/&amp;/g, '&');
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return null;
}

function pickHighestResFromSrcset(srcset: string): string | null {
  const parts = srcset
    .split(',')
    .map((s) => s.trim().split(/\s+/))
    .filter((p) => p[0]);
  if (parts.length === 0) return null;
  // Last entry in Letterboxd srcset is typically 2x highest resolution
  return normalizeExternalUrl(parts[parts.length - 1][0]);
}

function isCloudflareOrBlocked(status: number, html: string): boolean {
  if (status === 403 || status === 429 || status === 503) return true;
  const lower = html.slice(0, 4000).toLowerCase();
  return (
    lower.includes('just a moment...') ||
    lower.includes('cf-browser-verification') ||
    lower.includes('challenge-platform') ||
    lower.includes('attention required! | cloudflare')
  );
}

function extractAvatarFromHtml(html: string): { avatarUrl: string | null; displayName: string | null } {
  let avatarUrl: string | null = null;

  // 1. Check .profile-avatar img or .avatar img (srcset first, then src)
  const avatarContainerRegexes = [
    /class="[^"]*profile-avatar[^"]*"[\s\S]{0,600}?<img[^>]+>/i,
    /class="[^"]*\bavatar\b[^"]*"[\s\S]{0,400}?<img[^>]+>/i,
  ];

  for (const re of avatarContainerRegexes) {
    const m = html.match(re);
    if (!m) continue;
    const imgTag = m[0];
    const srcset = imgTag.match(/srcset=["']([^"']+)["']/i)?.[1];
    const src = imgTag.match(/src=["']([^"']+)["']/i)?.[1];
    const candidate = (srcset ? pickHighestResFromSrcset(srcset) : null) || normalizeExternalUrl(src);
    if (candidate && !candidate.includes('empty-avatar') && !candidate.includes('default-avatar')) {
      avatarUrl = candidate;
      break;
    }
  }

  // 2. Check og:image meta tag if it points to an avatar CDN
  if (!avatarUrl) {
    const ogImg =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];
    const norm = normalizeExternalUrl(ogImg);
    if (norm && (norm.includes('/avatar/') || norm.includes('gravatar.com'))) {
      avatarUrl = norm;
    }
  }

  // 3. Direct CDN avatar URL pattern fallback in profile HTML
  if (!avatarUrl) {
    const cdnMatch = html.match(
      /(?:https?:)?\/\/(?:a\.ltrbxd\.com\/resized\/avatar\/|secure\.gravatar\.com\/avatar\/)[^"'\s<>)]+/i
    );
    if (cdnMatch) {
      avatarUrl = normalizeExternalUrl(cdnMatch[0]);
    }
  }

  // Extract display name if available
  let displayName: string | null = null;
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
  if (ogTitle) {
    const cleaned = ogTitle.replace(/[’']s profile$/i, '').replace(/\s*•\s*Letterboxd$/i, '').trim();
    if (cleaned) displayName = cleaned;
  }

  return { avatarUrl, displayName };
}

export async function fetchLetterboxdAvatar(rawUsername: string): Promise<AvatarLookupResult> {
  const username = normalizeLetterboxdUsername(rawUsername);
  const cached = avatarCache.get(username);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const profileUrl = `https://letterboxd.com/${username}/`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(profileUrl, {
      headers: {
        'User-Agent': STANDARD_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const html = await res.text();

    if (res.status === 404) {
      const result: AvatarLookupResult = {
        ok: false,
        blocked: false,
        status: 404,
        username,
        avatarUrl: null,
        proxiedAvatarUrl: null,
        displayName: null,
        reason: `Letterboxd user "@${username}" was not found.`,
      };
      avatarCache.set(username, { value: result, expiresAt: Date.now() + 5 * 60 * 1000 });
      return result;
    }

    if (isCloudflareOrBlocked(res.status, html) || !res.ok) {
      const result: AvatarLookupResult = {
        ok: false,
        blocked: true,
        status: res.status,
        username,
        avatarUrl: null,
        proxiedAvatarUrl: null,
        displayName: null,
        reason:
          'Letterboxd blocked automated profile page access (HTTP ' +
          res.status +
          '). Falling back cleanly — you can upload or paste your avatar manually.',
      };
      avatarCache.set(username, { value: result, expiresAt: Date.now() + 5 * 60 * 1000 });
      return result;
    }

    const { avatarUrl, displayName } = extractAvatarFromHtml(html);
    const result: AvatarLookupResult = {
      ok: Boolean(avatarUrl),
      blocked: false,
      status: res.status,
      username,
      avatarUrl,
      proxiedAvatarUrl: avatarUrl ? `/api/avatar-proxy?url=${encodeURIComponent(avatarUrl)}` : null,
      displayName,
      reason: avatarUrl ? undefined : 'No custom avatar found on this Letterboxd profile.',
    };
    avatarCache.set(username, { value: result, expiresAt: Date.now() + 15 * 60 * 1000 });
    return result;
  } catch {
    clearTimeout(timeout);
    const result: AvatarLookupResult = {
      ok: false,
      blocked: false,
      status: 0,
      username,
      avatarUrl: null,
      proxiedAvatarUrl: null,
      displayName: null,
      reason: 'Could not reach Letterboxd profile right now.',
    };
    avatarCache.set(username, { value: result, expiresAt: Date.now() + 2 * 60 * 1000 });
    return result;
  }
}

export function classifyLetterboxdPosterSource(rawUrl: string): 'letterboxd-custom' | 'letterboxd' {
  const lower = rawUrl.toLowerCase();
  if (lower.includes('/alternative-poster/') || lower.includes('custom-poster')) {
    return 'letterboxd-custom';
  }
  return 'letterboxd';
}

export async function fetchLetterboxdPagePoster(letterboxdUri: string): Promise<ReviewPosterLookupResult> {
  const normalizedUri = normalizeExternalUrl(letterboxdUri);
  if (!normalizedUri) {
    return { ok: false, blocked: false, posterUrl: null, proxiedPosterUrl: null, posterSource: null };
  }

  const cached = reviewPosterCache.get(normalizedUri);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizedUri);
  } catch {
    return { ok: false, blocked: false, posterUrl: null, proxiedPosterUrl: null, posterSource: null };
  }
  if (parsed.hostname !== 'letterboxd.com' && parsed.hostname !== 'www.letterboxd.com' && parsed.hostname !== 'boxd.it') {
    return { ok: false, blocked: false, posterUrl: null, proxiedPosterUrl: null, posterSource: null };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(normalizedUri, {
      headers: {
        'User-Agent': STANDARD_UA,
        Accept: 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    const html = await res.text();

    if (isCloudflareOrBlocked(res.status, html) || !res.ok) {
      const blockedRes: ReviewPosterLookupResult = {
        ok: false,
        blocked: true,
        posterUrl: null,
        proxiedPosterUrl: null,
        posterSource: null,
      };
      reviewPosterCache.set(normalizedUri, { value: blockedRes, expiresAt: Date.now() + 10 * 60 * 1000 });
      return blockedRes;
    }

    // Look for rendered poster <img> inside .film-poster / .poster or data-image / srcset
    let posterUrl: string | null = null;

    // Prioritize explicit alternative-poster (Patron custom poster) URLs if present
    const altMatch = html.match(
      /(?:https?:)?\/\/a\.ltrbxd\.com\/resized\/alternative-poster\/[^"'\s<>)]+/i
    );
    if (altMatch) {
      posterUrl = normalizeExternalUrl(altMatch[0]);
    }

    if (!posterUrl) {
      const posterContainerRegexes = [
        /class="[^"]*film-poster[^"]*"[\s\S]{0,900}?<img[^>]+>/i,
        /class="[^"]*\bposter\b[^"]*"[\s\S]{0,900}?<img[^>]+>/i,
      ];
      for (const re of posterContainerRegexes) {
        const m = html.match(re);
        if (!m) continue;
        const imgTag = m[0];
        const srcset = imgTag.match(/srcset=["']([^"']+)["']/i)?.[1];
        const dataImg = imgTag.match(/data-image=["']([^"']+)["']/i)?.[1];
        const src = imgTag.match(/src=["']([^"']+)["']/i)?.[1];
        const candidate =
          (srcset ? pickHighestResFromSrcset(srcset) : null) ||
          normalizeExternalUrl(dataImg) ||
          normalizeExternalUrl(src);
        if (candidate && !candidate.includes('empty-poster') && candidate.includes('ltrbxd.com')) {
          posterUrl = candidate;
          break;
        }
      }
    }

    const posterSource = posterUrl ? classifyLetterboxdPosterSource(posterUrl) : null;
    const result: ReviewPosterLookupResult = {
      ok: Boolean(posterUrl),
      blocked: false,
      posterUrl,
      proxiedPosterUrl: posterUrl ? `/api/image-proxy?url=${encodeURIComponent(posterUrl)}` : null,
      posterSource,
    };
    reviewPosterCache.set(normalizedUri, { value: result, expiresAt: Date.now() + 30 * 60 * 1000 });
    return result;
  } catch {
    clearTimeout(timeout);
    const errRes: ReviewPosterLookupResult = {
      ok: false,
      blocked: false,
      posterUrl: null,
      proxiedPosterUrl: null,
      posterSource: null,
    };
    reviewPosterCache.set(normalizedUri, { value: errRes, expiresAt: Date.now() + 2 * 60 * 1000 });
    return errRes;
  }
}
