import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';

process.env.PGLITE_DIR ??= 'memory://';

const { default: profileRouter } = await import('../server/routes/library.js');
const { default: letterboxdRouter } = await import('../server/routes/letterboxd.js');
const { default: uploadsRouter } = await import('../server/routes/uploads.js');
const { closeDb } = await import('../server/db.js');
const { DATA_DIR } = await import('../server/config.js');

// Each test gets its own session, so libraries never overlap.
const run = `test${process.pid}`;
let session = '';
let n = 0;

const item = (title: string, year: number, date: string, review = '', slug = title) => `<item>
  <link>https://letterboxd.com/ada/film/${encodeURIComponent(slug)}/</link>
  <letterboxd:watchedDate>${date}</letterboxd:watchedDate>
  <letterboxd:filmTitle>${title}</letterboxd:filmTitle>
  <letterboxd:filmYear>${year}</letterboxd:filmYear>
  <letterboxd:memberRating>4.0</letterboxd:memberRating>
  <description><![CDATA[<p>${review || 'Watched on Monday December 28, 2026.'}</p>]]></description>
</item>`;
const feed = (...items: string[]) =>
  `<rss><channel><title>Letterboxd - Ada</title>${items.join('')}</channel></rss>`;

let rss = feed();
let rssStatus = 200;
const realFetch = globalThis.fetch;
let base = '';
let server: ReturnType<ReturnType<typeof express>['listen']>;

before(async () => {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    if (url.startsWith(base)) return realFetch(input, init);
    if (url.endsWith('/rss/')) return new Response(rss, { status: rssStatus });
    throw new Error(`Unexpected request: ${url}`);
  }) as typeof fetch;
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json());
  app.use((req: any, _res, next) => {
    req.frameSessionId = session;
    next();
  });
  app.use('/api/profile', profileRouter);
  app.use('/api/letterboxd', letterboxdRouter);
  app.use('/api/uploads', uploadsRouter);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(() => {
  session = `${run}-${++n}`;
  rss = feed();
  rssStatus = 200;
});

after(async () => {
  server.close();
  await closeDb();
  globalThis.fetch = realFetch;
  for (let i = 1; i <= n; i++) {
    fs.rmSync(path.join(DATA_DIR, 'sessions', `${run}-${i}.json`), { force: true });
  }
});

async function call(url: string, body?: unknown) {
  const init: RequestInit | undefined =
    body instanceof FormData
      ? { method: 'POST', body }
      : body
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : undefined;
  // One client address per test keeps rate limits independent.
  const res = await fetch(base + url, { ...init, headers: { ...init?.headers, 'X-Forwarded-For': `10.0.0.${n}` } });
  return { status: res.status, body: (await res.json()) as any };
}

function upload(files: Record<string, string>) {
  const form = new FormData();
  for (const [name, text] of Object.entries(files)) form.append('files', new Blob([text]), name);
  return call('/api/letterboxd/import', form);
}

const diary = (rows: string[]) =>
  ['Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date', ...rows].join('\n');

test('lookup finds a profile and saves nothing', async () => {
  rss = feed(item('Heat', 1995, '2026-01-02', 'Great'));
  const found = await call('/api/profile/lookup', { username: 'https://letterboxd.com/Ada/' });
  assert.equal(found.status, 200);
  assert.equal(found.body.username, 'ada');
  assert.equal(found.body.displayName, 'Ada');
  assert.equal(found.body.avatarUrl, null);
  assert.equal((await call('/api/profile')).body.profile, null);
});

test('lookup rejects bad names and reports a refusal without retrying elsewhere', async () => {
  assert.equal((await call('/api/profile/lookup', { username: '../etc' })).status, 400);
  rssStatus = 403;
  const refused = await call('/api/profile/lookup', { username: 'ada' });
  assert.equal(refused.status, 422);
  assert.match(refused.body.error, /403/);
});

test('refreshing the feed does not duplicate, and an edited review updates in place', async () => {
  rss = feed(item('Heat', 1995, '2026-01-02', 'Great'), item('Ran', 1985, '2026-01-01'));
  const first = await call('/api/profile/confirm', { username: 'ada' });
  assert.equal(first.body.job.added, 2);
  assert.equal((await call('/api/profile/confirm', { username: 'ada' })).body.job.added, 0);
  rss = feed(item('Heat', 1995, '2026-01-02', 'Even better'));
  const edited = await call('/api/profile/confirm', { username: 'ada' });
  assert.deepEqual([edited.body.job.added, edited.body.job.updated], [0, 1]);
  const page = await call('/api/profile/films?kind=reviewed');
  assert.deepEqual(page.body.items.map((e: any) => e.reviewText), ['Even better']);
});

test('a failed import is recorded and a retry succeeds', async () => {
  rss = feed(item('Heat', 1995, '2026-01-02'));
  await call('/api/profile/confirm', { username: 'ada' });
  rssStatus = 500;
  assert.equal((await call('/api/profile/confirm', { username: 'ada' })).status, 422);
  rssStatus = 200;
  await call('/api/profile/confirm', { username: 'ada' });
  const overview = await call('/api/profile');
  assert.deepEqual(overview.body.jobs.map((j: any) => j.status), ['completed', 'failed', 'completed']);
  assert.equal(overview.body.stats.entries, 1);
});

test('switching accounts needs confirmation and keeps the library if the fetch fails', async () => {
  rss = feed(item('Heat', 1995, '2026-01-02'));
  await call('/api/profile/confirm', { username: 'ada' });
  assert.equal((await call('/api/profile/confirm', { username: 'bob' })).status, 409);
  rssStatus = 404;
  assert.equal((await call('/api/profile/confirm', { username: 'bob', replace: true })).status, 422);
  assert.equal((await call('/api/profile')).body.stats.entries, 1);
});

test('export and feed merge into one log per viewing, markers fold into it', async () => {
  rss = feed(item('Heat', 1995, '2026-01-02', 'Great'));
  await call('/api/profile/confirm', { username: 'ada' });
  const files = {
    'diary.csv': diary(['2026-01-02,Heat,1995,https://boxd.it/a,4,,,2026-01-02', '2025-03-01,Heat,1995,https://boxd.it/b,3,Yes,,2025-03-01']),
    'watched.csv': 'Date,Name,Year,Letterboxd URI\n2024-01-01,Heat,1995,x\n2024-01-01,Ran,1985,y',
    'profile.csv': 'Date Joined,Username,Given Name,Family Name,Bio\n2020-01-01,ada,Ada,L,Loves film',
  };
  assert.equal((await upload(files)).status, 200);
  assert.equal((await upload(files)).body.job.added, 0);
  const overview = await call('/api/profile');
  assert.deepEqual(overview.body.stats, { entries: 3, reviews: 1, diary: 2, films: 2 });
  assert.equal(overview.body.profile.bio, 'Loves film');
  // Heat has a review on one log, so it is not a logged-only film.
  const logged = await call('/api/profile/films?kind=logged');
  assert.deepEqual(logged.body.items.map((e: any) => e.title), ['Ran']);
});

test('a marker imported first is replaced by the real diary log', async () => {
  await upload({ 'ratings.csv': 'Date,Name,Year,Letterboxd URI,Rating\n2024-01-01,Ran,1985,x,5' });
  await upload({ 'diary.csv': diary(['2025-01-01,Ran,1985,y,,,,2025-01-01']) });
  const page = await call('/api/profile/films');
  assert.equal(page.body.total, 1);
  assert.deepEqual([page.body.items[0].rating, page.body.items[0].watchedDate], [5, '2025-01-01']);
});

test('two different reviews of a film on one day are both kept', async () => {
  const reviews = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\n' +
    '2026-01-01,Heat,1995,a,4,,First take,,2026-01-01\n2026-01-01,Heat,1995,b,5,,Second take,,2026-01-01';
  await upload({ 'reviews.csv': reviews });
  await upload({ 'reviews.csv': reviews });
  assert.equal((await call('/api/profile/films')).body.total, 2);
});

test('a large import is paginated, filtered and sorted without truncation', async () => {
  const rows = Array.from({ length: 1234 }, (_, i) => {
    const date = new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
    return `${date},Film ${i},${1990 + (i % 10)},u${i},${(i % 5) + 1},,,${date}`;
  });
  assert.equal((await upload({ 'diary.csv': diary(rows) })).body.job.added, 1234);

  const seen = new Set<string>();
  for (let page = 1; page <= 13; page++) {
    const res = await call(`/api/profile/films?pageSize=100&page=${page}`);
    assert.equal(res.body.total, 1234);
    assert.equal(res.body.pages, 13);
    res.body.items.forEach((e: any) => seen.add(e.id));
  }
  assert.equal(seen.size, 1234);
  assert.equal((await call('/api/profile/films')).body.items[0].title, 'Film 1233');
  assert.equal((await call('/api/profile/films?sort=oldest')).body.items[0].title, 'Film 0');
  assert.equal((await call('/api/profile/films?year=1993')).body.total, 124);
  assert.equal((await call('/api/profile/films?rating=5&year=1994')).body.total, 123);
  assert.equal((await call('/api/profile/films?search=film%20123')).body.total, 5);
  assert.equal((await call('/api/letterboxd/reviews')).body.reviews.length, 1234);
});

test('an import with unreadable rows is marked partial', async () => {
  const res = await upload({ 'diary.csv': diary(['2026-01-01,Heat,1995,a,4,,,2026-01-01', '2026-01-02,,1995,b,4,,,2026-01-02']) });
  assert.equal(res.body.job.status, 'partial');
  assert.match(res.body.job.warnings[0], /1 row/);
});

test('a bad or foreign export never empties the library', async () => {
  rss = feed(item('Heat', 1995, '2026-01-02'));
  await call('/api/profile/confirm', { username: 'ada' });
  const foreign = await upload({ 'profile.csv': 'Date Joined,Username\n2020-01-01,bob', 'diary.csv': diary(['2026-01-01,Ran,1985,a,4,,,2026-01-01']) });
  assert.equal(foreign.status, 400);
  assert.equal((await upload({ 'notes.txt': 'hello' })).status, 400);
  assert.equal((await call('/api/profile')).body.stats.entries, 1);
});

test('uploads are checked by content, not name', async () => {
  const form = new FormData();
  form.append('image', new Blob(['<script>'], { type: 'image/png' }), 'x.png');
  assert.equal((await call('/api/uploads', form)).status, 400);
});

test('repeated lookups are rate limited', async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 16; i++) statuses.push((await call('/api/profile/lookup', { username: 'ada' })).status);
  assert.equal(statuses.filter((s) => s === 200).length, 15);
  assert.equal(statuses.at(-1), 429);
});
