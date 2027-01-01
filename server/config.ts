import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(PROJECT_ROOT, 'server', 'data');
export const UPLOADS_DIR = path.join(PROJECT_ROOT, 'server', 'uploads');
const ENV_PATH = path.join(PROJECT_ROOT, '.env');
const ENV_LOCAL_PATH = path.join(PROJECT_ROOT, '.env.local');

function loadEnvFiles() {
  if (fs.existsSync(ENV_PATH)) {
    dotenv.config({ path: ENV_PATH });
  }
  if (fs.existsSync(ENV_LOCAL_PATH)) {
    dotenv.config({ path: ENV_LOCAL_PATH, override: true });
  }
}

loadEnvFiles();

export const PORT = Number(process.env.PORT || 4000);

export interface TmdbCredentialInfo {
  apiKey: string;
  readAccessToken: string;
  configured: boolean;
  locked: boolean;
  authMode: 'bearer' | 'api_key' | 'none';
  source: 'env_local' | 'env' | 'none';
  maskedHint: string | null;
}

export function isTmdbConfigLocked(): boolean {
  if (process.env.LOCK_TMDB_CONFIG === 'true') return true;
  if (
    process.env.NODE_ENV === 'production' &&
    Boolean((process.env.TMDB_READ_ACCESS_TOKEN || '').trim() || (process.env.TMDB_API_KEY || '').trim())
  ) {
    return true;
  }
  return false;
}

function maskSecret(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 6) return '••••';
  return `••••••${trimmed.slice(-4)}`;
}

export function getTmdbCredentials(): TmdbCredentialInfo {
  let localToken = '';
  let localApiKey = '';

  if (fs.existsSync(ENV_LOCAL_PATH)) {
    const parsed = dotenv.parse(fs.readFileSync(ENV_LOCAL_PATH, 'utf-8'));
    localToken = (parsed.TMDB_READ_ACCESS_TOKEN || '').trim();
    localApiKey = (parsed.TMDB_API_KEY || '').trim();
  }

  const readAccessToken = localToken || (process.env.TMDB_READ_ACCESS_TOKEN || '').trim();
  const apiKey = localApiKey || (process.env.TMDB_API_KEY || '').trim();
  const locked = isTmdbConfigLocked();

  if (readAccessToken) {
    return {
      apiKey,
      readAccessToken,
      configured: true,
      locked,
      authMode: 'bearer',
      source: localToken ? 'env_local' : 'env',
      maskedHint: maskSecret(readAccessToken),
    };
  }

  if (apiKey) {
    return {
      apiKey,
      readAccessToken: '',
      configured: true,
      locked,
      authMode: 'api_key',
      source: localApiKey ? 'env_local' : 'env',
      maskedHint: maskSecret(apiKey),
    };
  }

  return {
    apiKey: '',
    readAccessToken: '',
    configured: false,
    locked,
    authMode: 'none',
    source: 'none',
    maskedHint: null,
  };
}

export function saveTmdbCredential(rawCredential: string): { mode: 'bearer' | 'api_key'; maskedHint: string } {
  const trimmed = rawCredential.trim();
  const isBearer = trimmed.startsWith('eyJ') || trimmed.length > 60;

  let existing: Record<string, string> = {};
  if (fs.existsSync(ENV_LOCAL_PATH)) {
    existing = dotenv.parse(fs.readFileSync(ENV_LOCAL_PATH, 'utf-8'));
  }

  if (isBearer) {
    existing.TMDB_READ_ACCESS_TOKEN = trimmed;
    delete existing.TMDB_API_KEY;
    process.env.TMDB_READ_ACCESS_TOKEN = trimmed;
  } else {
    existing.TMDB_API_KEY = trimmed;
    delete existing.TMDB_READ_ACCESS_TOKEN;
    process.env.TMDB_API_KEY = trimmed;
  }

  const lines = [
    '# Local FRAME backend credentials (git-ignored)',
    ...Object.entries(existing).map(([k, v]) => `${k}=${v}`),
    '',
  ];
  fs.writeFileSync(ENV_LOCAL_PATH, lines.join('\n'), 'utf-8');

  return {
    mode: isBearer ? 'bearer' : 'api_key',
    maskedHint: maskSecret(trimmed),
  };
}

export function clearLocalTmdbCredential(): void {
  if (fs.existsSync(ENV_LOCAL_PATH)) {
    const existing = dotenv.parse(fs.readFileSync(ENV_LOCAL_PATH, 'utf-8'));
    delete existing.TMDB_API_KEY;
    delete existing.TMDB_READ_ACCESS_TOKEN;

    const remaining = Object.entries(existing);
    if (remaining.length === 0) {
      fs.unlinkSync(ENV_LOCAL_PATH);
    } else {
      fs.writeFileSync(
        ENV_LOCAL_PATH,
        remaining.map(([k, v]) => `${k}=${v}`).join('\n') + '\n',
        'utf-8'
      );
    }
  }
  delete process.env.TMDB_API_KEY;
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  if (fs.existsSync(ENV_PATH)) {
    dotenv.config({ path: ENV_PATH });
  }
}
