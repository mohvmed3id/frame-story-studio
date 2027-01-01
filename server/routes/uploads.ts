import path from 'node:path';
import fs from 'node:fs';
import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { UPLOADS_DIR } from '../config.js';
import { rateLimit } from '../utils/rateLimit.js';

const router = Router();

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXT.has(ext) ? ext : '.png';
    cb(null, `${uuidv4()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.mimetype.startsWith('image/') && ALLOWED_EXT.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only PNG, JPG, WEBP, and GIF images are supported.'));
    }
  },
});

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.webp',
};

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  ) {
    return true;
  }
  return false;
}

function isImage(head: Buffer): boolean {
  const ascii = head.toString('latin1');
  return (
    head.subarray(0, 4).toString('hex') === '89504e47' ||
    head.subarray(0, 3).toString('hex') === 'ffd8ff' ||
    ascii.startsWith('GIF8') ||
    (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') ||
    ascii.slice(4, 8) === 'ftyp'
  );
}

router.post('/', rateLimit(30), upload.single('image'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No image file provided.' });
    return;
  }
  const head = Buffer.alloc(12);
  const fd = fs.openSync(req.file.path, 'r');
  fs.readSync(fd, head, 0, 12, 0);
  fs.closeSync(fd);
  if (!isImage(head)) {
    fs.unlinkSync(req.file.path);
    res.status(400).json({ error: 'That file is not a PNG, JPG, WEBP, or GIF image.' });
    return;
  }
  res.status(201).json({
    url: `/uploads/${req.file.filename}`,
    filename: req.file.filename,
    size: req.file.size,
  });
});

// Download an external image URL onto backend storage so canvas 1080x1920 PNG export stays 100% CORS-clean
router.post('/from-url', rateLimit(30), async (req, res) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Please paste an image URL.' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.status(400).json({ error: 'Invalid URL format. Please paste a direct https:// image link.' });
    return;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    res.status(400).json({ error: 'Only http:// and https:// image links are supported.' });
    return;
  }

  if (isPrivateOrLocalHost(parsed.hostname)) {
    res.status(400).json({ error: 'Local or private network URLs are not allowed.' });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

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
      res.status(400).json({ error: `Could not fetch image (HTTP ${upstream.status}).` });
      return;
    }

    const contentTypeRaw = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentTypeRaw.startsWith('image/')) {
      res.status(400).json({
        error:
          'That link points to a webpage, not a direct image. Right-click the image and pick "Copy image address" or "Copy image".',
      });
      return;
    }

    const arrayBuf = await upstream.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length === 0) {
      res.status(400).json({ error: 'Downloaded image was empty.' });
      return;
    }
    if (!isImage(buf.subarray(0, 12))) {
      res.status(400).json({ error: 'That link did not return a PNG, JPG, WEBP, or GIF image.' });
      return;
    }
    if (buf.length > 15 * 1024 * 1024) {
      res.status(400).json({ error: 'Image is larger than 15 MB.' });
      return;
    }

    const extFromMime = MIME_TO_EXT[contentTypeRaw];
    const extFromPath = path.extname(parsed.pathname).toLowerCase();
    const ext = extFromMime || (ALLOWED_EXT.has(extFromPath) ? extFromPath : '.jpg');
    const filename = `${uuidv4()}${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);

    res.status(201).json({
      url: `/uploads/${filename}`,
      filename,
      size: buf.length,
    });
  } catch (err) {
    clearTimeout(timeout);
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Timed out downloading image URL.'
        : 'Failed to download image from URL. Try copying the image itself and pasting (Ctrl+V).';
    res.status(400).json({ error: msg });
  }
});

export default router;
