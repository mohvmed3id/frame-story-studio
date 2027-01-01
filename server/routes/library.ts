import { Router, type Request, type Response, type NextFunction } from 'express';
import { readStore, writeStore } from '../store.js';
import { getProfile, libraryPage, libraryStats, listJobs, runImport, saveProfile } from '../library.js';
import { fetchLetterboxdUserRss, normalizeLetterboxdUsername } from '../utils/letterboxdRss.js';
import { rateLimit } from '../utils/rateLimit.js';
import { getReqSessionId } from '../utils/session.js';

export const RSS_NOTICE =
  "Letterboxd's RSS feed only holds your most recent activity and has no older pages. For your complete history, upload your Letterboxd export ZIP.";

export const wrap =
  (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

const router = Router();

function username(raw: unknown, res: Response): string | null {
  try {
    if (typeof raw !== 'string') throw new Error('Please enter your Letterboxd username.');
    return normalizeLetterboxdUsername(raw);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
    return null;
  }
}

/** Reads the public feed and saves nothing. */
router.post(
  '/lookup',
  rateLimit(15),
  wrap(async (req, res) => {
    const name = username(req.body?.username, res);
    if (!name) return;
    const current = await getProfile(getReqSessionId(req));
    const same = current?.username.toLowerCase() === name;
    try {
      const feed = await fetchLetterboxdUserRss(name);
      res.json({
        username: feed.username,
        displayName: feed.displayName,
        avatarUrl: same ? readStore(getReqSessionId(req)).settings.avatarUrl : null,
        bio: same ? current!.bio : null,
        recentCount: feed.entries.length,
        recentTitles: feed.entries.slice(0, 4).map((e) => e.title),
        replaces: current && !same ? current.username : null,
        notice: RSS_NOTICE,
      });
    } catch (err) {
      res.status(422).json({ error: (err as Error).message });
    }
  })
);

/** Saves the profile the user confirmed and imports its recent activity. */
router.post(
  '/confirm',
  rateLimit(10),
  wrap(async (req, res) => {
    const name = username(req.body?.username, res);
    if (!name) return;
    const sid = getReqSessionId(req);
    const current = await getProfile(sid);
    const switching = Boolean(current && current.username.toLowerCase() !== name);
    if (switching && req.body?.replace !== true) {
      res.status(409).json({ error: `This library belongs to @${current!.username}. Confirm replacing it.` });
      return;
    }

    let outcome;
    try {
      // Fetch first: a failed fetch must leave the current library in place.
      let feed: Awaited<ReturnType<typeof fetchLetterboxdUserRss>> | undefined;
      let failure: unknown;
      try {
        feed = await fetchLetterboxdUserRss(name);
      } catch (err) {
        failure = err;
      }
      outcome = await runImport(
        sid,
        'rss',
        name,
        () => {
          if (!feed) throw failure;
          return { ...feed, warnings: [RSS_NOTICE] };
        },
        { replace: switching }
      );
    } catch (err) {
      res.status(422).json({ error: (err as Error).message });
      return;
    }

    const store = readStore(sid);
    if (switching) store.settings.avatarUrl = null;
    Object.assign(store.settings, {
      username: name,
      displayName: outcome.data.displayName,
      letterboxdConnected: true,
      letterboxdProfileUrl: outcome.data.profileUrl,
      lastLetterboxdImportAt: new Date().toISOString(),
      lastLetterboxdImportFiles: [`RSS (@${name})`],
    });
    writeStore(store, sid);
    await saveProfile(sid, {
      username: name,
      displayName: outcome.data.displayName,
      bio: null,
      avatarUrl: store.settings.avatarUrl,
    });
    res.json({ success: true, job: outcome.job });
  })
);

router.get(
  '/',
  wrap(async (req, res) => {
    const sid = getReqSessionId(req);
    const profile = await getProfile(sid);
    if (!profile) {
      res.json({ profile: null });
      return;
    }
    const [stats, jobs, recent] = await Promise.all([
      libraryStats(sid),
      listJobs(sid, 5),
      libraryPage(sid, { kind: 'reviewed', pageSize: 6 }),
    ]);
    res.json({
      profile: { ...profile, avatarUrl: readStore(sid).settings.avatarUrl ?? profile.avatarUrl },
      stats,
      jobs,
      recentReviews: recent.items,
      hasExport: jobs.some((j) => j.source === 'export' && j.status !== 'failed'),
      notice: RSS_NOTICE,
    });
  })
);

router.get(
  '/films',
  wrap(async (req, res) => {
    const q = req.query;
    const text = (v: unknown) => (typeof v === 'string' ? v : '');
    const rating = text(q.rating);
    res.json(
      await libraryPage(getReqSessionId(req), {
        search: text(q.search).trim().slice(0, 100),
        kind: q.kind === 'reviewed' || q.kind === 'logged' ? q.kind : 'all',
        rating: rating === 'none' ? 'none' : /^([0-4](\.5)?|5)$/.test(rating) ? Number(rating) : null,
        year: /^\d{4}$/.test(text(q.year)) ? Number(q.year) : null,
        sort: q.sort === 'oldest' ? 'oldest' : 'newest',
        page: Number(q.page) || 1,
        pageSize: Number(q.pageSize) || 24,
      })
    );
  })
);

export default router;
