import type { Request, Response, NextFunction } from 'express';

/** Fixed-window limit per client IP, held in memory (one replica). */
export function rateLimit(max: number, windowMs = 60_000) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    const key = req.ip || 'unknown';
    let hit = hits.get(key);
    if (!hit || hit.reset <= now) hits.set(key, (hit = { count: 0, reset: now + windowMs }));
    if (++hit.count > max) {
      res.setHeader('Retry-After', Math.ceil((hit.reset - now) / 1000));
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }
    next();
  };
}
