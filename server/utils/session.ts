import type { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

export type RequestWithSession = Request & { frameSessionId?: string };

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

export function frameSessionMiddleware(req: Request, res: Response, next: NextFunction) {
  const r = req as RequestWithSession;

  // On local non-production runs, share the single local studio store across localhost & LAN phone
  if (process.env.NODE_ENV !== 'production' && process.env.MULTI_USER_SESSIONS !== 'true') {
    r.frameSessionId = 'default';
    next();
    return;
  }

  const cookies = parseCookies(req.headers.cookie);
  let sid = cookies.frame_sid;
  if (!sid || !/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
    sid = uuidv4();
    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader(
      'Set-Cookie',
      `frame_sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 365}${
        isSecure ? '; Secure' : ''
      }`
    );
  }
  r.frameSessionId = sid;
  next();
}

export function getReqSessionId(req: Request): string | undefined {
  return (req as RequestWithSession).frameSessionId;
}
