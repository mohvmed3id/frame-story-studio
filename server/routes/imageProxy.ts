import type { Request, Response } from 'express';

export const ALLOWED_PROXY_CDN_HOSTS = new Set([
  'a.ltrbxd.com',
  's.ltrbxd.com',
  'ltrbxd.com',
  'secure.gravatar.com',
  'www.gravatar.com',
  'gravatar.com',
  'image.tmdb.org',
]);

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  );
}

export function isAllowedProxyUrl(rawUrl: string): URL | null {
  try {
    const normalized = rawUrl.trim().startsWith('//') ? `https:${rawUrl.trim()}` : rawUrl.trim();
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLocalHostname(parsed.hostname)) return null;
    if (!ALLOWED_PROXY_CDN_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function handleCdnImageProxy(req: Request, res: Response): Promise<void> {
  const rawUrl = String(req.query.url || '');
  const parsed = isAllowedProxyUrl(rawUrl);
  if (!parsed) {
    res.status(400).json({ error: 'Disallowed or invalid CDN image URL.' });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const upstream = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'FRAME-Studio/1.0 (+https://localhost)',
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      res.status(upstream.status).send('Image unavailable');
      return;
    }

    const contentType = (upstream.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!contentType.startsWith('image/')) {
      res.status(400).send('Upstream did not return an image');
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > 12 * 1024 * 1024) {
      res.status(413).send('Image too large');
      return;
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(buf);
  } catch {
    clearTimeout(timeout);
    res.status(502).send('Failed to fetch CDN image');
  }
}
