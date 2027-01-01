import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { PORT, PROJECT_ROOT, UPLOADS_DIR, getTmdbCredentials } from './config.js';
import letterboxdRouter from './routes/letterboxd.js';
import tmdbRouter from './routes/tmdb.js';
import designsRouter from './routes/designs.js';
import settingsRouter from './routes/settings.js';
import libraryRouter from './routes/library.js';
import uploadsRouter from './routes/uploads.js';
import { handleCdnImageProxy } from './routes/imageProxy.js';
import { db } from './db.js';
import { frameSessionMiddleware } from './utils/session.js';

const app = express();

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));
app.use(frameSessionMiddleware);

// Serve uploaded avatars and custom backgrounds with CORS headers for canvas export
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  },
  express.static(UPLOADS_DIR)
);

// Health endpoint
app.get('/api/health', (_req, res) => {
  const tmdb = getTmdbCredentials();
  res.json({
    status: 'ok',
    service: 'FRAME Studio API',
    tmdbConfigured: tmdb.configured,
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.get('/api/avatar-proxy', handleCdnImageProxy);
app.get('/api/image-proxy', handleCdnImageProxy);
app.use('/api/letterboxd', letterboxdRouter);
app.use('/api/profile', libraryRouter);
app.use('/api/tmdb', tmdbRouter);
app.use('/api/designs', designsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/uploads', uploadsRouter);

// Serve built frontend in production
const distDir = path.join(PROJECT_ROOT, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Error handling middleware
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[FRAME API Error]', err);
  // Upload rejections are the client's to fix; anything else stays in the log.
  const rejected = err.name === 'MulterError' || err.message.startsWith('Only ');
  res.status(rejected ? 400 : 500).json({ error: rejected ? err.message : 'Something went wrong. Please try again.' });
});

// Open the database at boot so the first visitor does not wait for it.
db().catch((err) => console.error('[FRAME DB] failed to open:', err.message));

app.listen(PORT, () => {
  const tmdb = getTmdbCredentials();
  console.log(`\n  FRAME Backend API running at http://localhost:${PORT}`);
  console.log(`  TMDB Integration: ${tmdb.configured ? `Connected (${tmdb.authMode})` : 'Not configured (set TMDB_READ_ACCESS_TOKEN or TMDB_API_KEY in .env)'}\n`);
});
