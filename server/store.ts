import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, UPLOADS_DIR } from './config.js';

export type PosterSource = 'letterboxd-custom' | 'letterboxd' | 'tmdb' | 'manual';

export interface LetterboxdReview {
  id: string;
  title: string;
  year: number | null;
  rating: number | null; // 0.5 to 5.0
  reviewText: string;
  watchedDate: string | null;
  loggedDate: string | null;
  rewatch: boolean;
  tags: string[];
  letterboxdUri: string | null;
  posterUrl?: string | null;
  customPosterUrl?: string | null;
  tmdbPosterUrl?: string | null;
  posterSource?: PosterSource | null;
  tmdbMovieId?: number | null;
  source: 'reviews' | 'diary' | 'ratings' | 'watched' | 'manual' | 'rss';
  importedAt: string;
}

export interface StoryDesign {
  id: string;
  title: string;
  templateId: string;
  movieTitle: string;
  movieYear: string;
  rating: number | null;
  reviewId: string | null;
  tmdbMovieId: number | null;
  thumbnailDataUrl: string | null;
  canvasJson: Record<string, unknown>;
  backgroundConfig: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface UserSettings {
  username: string;
  displayName: string;
  avatarUrl: string | null;
  letterboxdConnected: boolean;
  letterboxdProfileUrl: string | null;
  defaultTemplateId: string;
  defaultStarColor: string;
  defaultShowBranding: boolean;
  snapToGuides: boolean;
  showSafeZones: boolean;
  lastLetterboxdImportAt: string | null;
  lastLetterboxdImportFiles: string[];
}

interface StoreSchema {
  reviews: LetterboxdReview[];
  designs: StoryDesign[];
  settings: UserSettings;
}

const DEFAULT_SETTINGS: UserSettings = {
  username: 'cinephile',
  displayName: 'Film Critic',
  avatarUrl: null,
  letterboxdConnected: false,
  letterboxdProfileUrl: null,
  defaultTemplateId: 'midnight-showcase',
  defaultStarColor: '#00e054',
  defaultShowBranding: true,
  snapToGuides: true,
  showSafeZones: false,
  lastLetterboxdImportAt: null,
  lastLetterboxdImportFiles: [],
};

const DEFAULT_STORE: StoreSchema = {
  reviews: [],
  designs: [],
  settings: DEFAULT_SETTINGS,
};

const STORE_FILE = path.join(DATA_DIR, 'store.json');
const SESSIONS_DIR = path.join(DATA_DIR, 'sessions');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(SESSIONS_DIR)) {
    fs.mkdirSync(SESSIONS_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function getStorePath(sessionId?: string): string {
  if (!sessionId || sessionId === 'default' || !/^[a-zA-Z0-9_-]{6,64}$/.test(sessionId)) {
    return STORE_FILE;
  }
  return path.join(SESSIONS_DIR, `${sessionId}.json`);
}

export function readStore(sessionId?: string): StoreSchema {
  ensureDirs();
  const filePath = getStorePath(sessionId);
  if (!fs.existsSync(filePath)) {
    writeStore(DEFAULT_STORE, sessionId);
    return structuredClone(DEFAULT_STORE);
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    const mergedSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
    if (
      parsed.settings &&
      parsed.settings.letterboxdConnected === undefined &&
      mergedSettings.username &&
      mergedSettings.username !== 'cinephile'
    ) {
      mergedSettings.letterboxdConnected = true;
      mergedSettings.letterboxdProfileUrl = `https://letterboxd.com/${mergedSettings.username}/`;
    }
    return {
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      designs: Array.isArray(parsed.designs) ? parsed.designs : [],
      settings: mergedSettings,
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function writeStore(data: StoreSchema, sessionId?: string): void {
  ensureDirs();
  const filePath = getStorePath(sessionId);
  const tempFile = `${filePath}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempFile, filePath);
}
