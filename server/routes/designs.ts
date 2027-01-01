import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { readStore, writeStore, type StoryDesign } from '../store.js';
import { getReqSessionId } from '../utils/session.js';

const router = Router();

router.get('/', (req, res) => {
  const store = readStore(getReqSessionId(req));
  const list = [...store.designs]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(({ canvasJson: _omit, ...summary }) => summary);
  res.json({ designs: list });
});

router.get('/:id', (req, res) => {
  const store = readStore(getReqSessionId(req));
  const found = store.designs.find((d) => d.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Design not found.' });
    return;
  }
  res.json({ design: found });
});

router.post('/', (req, res) => {
  const {
    title,
    templateId,
    movieTitle,
    movieYear,
    rating,
    reviewId,
    tmdbMovieId,
    thumbnailDataUrl,
    canvasJson,
    backgroundConfig,
  } = req.body || {};

  if (!canvasJson || typeof canvasJson !== 'object') {
    res.status(400).json({ error: 'Canvas JSON is required.' });
    return;
  }

  const now = new Date().toISOString();
  const design: StoryDesign = {
    id: uuidv4(),
    title: typeof title === 'string' && title.trim() ? title.trim() : 'Untitled Story',
    templateId: typeof templateId === 'string' ? templateId : 'midnight-showcase',
    movieTitle: typeof movieTitle === 'string' ? movieTitle : '',
    movieYear: typeof movieYear === 'string' ? movieYear : '',
    rating: typeof rating === 'number' ? rating : null,
    reviewId: typeof reviewId === 'string' ? reviewId : null,
    tmdbMovieId: typeof tmdbMovieId === 'number' ? tmdbMovieId : null,
    thumbnailDataUrl: typeof thumbnailDataUrl === 'string' ? thumbnailDataUrl : null,
    canvasJson,
    backgroundConfig: backgroundConfig && typeof backgroundConfig === 'object' ? backgroundConfig : {},
    createdAt: now,
    updatedAt: now,
  };

  const sid = getReqSessionId(req);
  const store = readStore(sid);
  store.designs.unshift(design);
  writeStore(store, sid);

  res.status(201).json({ design });
});

router.put('/:id', (req, res) => {
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  const idx = store.designs.findIndex((d) => d.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Design not found.' });
    return;
  }

  const current = store.designs[idx];
  const body = req.body || {};

  const updated: StoryDesign = {
    ...current,
    title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : current.title,
    templateId: typeof body.templateId === 'string' ? body.templateId : current.templateId,
    movieTitle: typeof body.movieTitle === 'string' ? body.movieTitle : current.movieTitle,
    movieYear: typeof body.movieYear === 'string' ? body.movieYear : current.movieYear,
    rating: body.rating !== undefined ? body.rating : current.rating,
    reviewId: body.reviewId !== undefined ? body.reviewId : current.reviewId,
    tmdbMovieId: body.tmdbMovieId !== undefined ? body.tmdbMovieId : current.tmdbMovieId,
    thumbnailDataUrl: body.thumbnailDataUrl !== undefined ? body.thumbnailDataUrl : current.thumbnailDataUrl,
    canvasJson: body.canvasJson && typeof body.canvasJson === 'object' ? body.canvasJson : current.canvasJson,
    backgroundConfig:
      body.backgroundConfig && typeof body.backgroundConfig === 'object'
        ? body.backgroundConfig
        : current.backgroundConfig,
    updatedAt: new Date().toISOString(),
  };

  store.designs[idx] = updated;
  writeStore(store, sid);
  res.json({ design: updated });
});

router.post('/:id/duplicate', (req, res) => {
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  const source = store.designs.find((d) => d.id === req.params.id);
  if (!source) {
    res.status(404).json({ error: 'Design not found.' });
    return;
  }

  const now = new Date().toISOString();
  const copy: StoryDesign = {
    ...structuredClone(source),
    id: uuidv4(),
    title: `${source.title} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };

  store.designs.unshift(copy);
  writeStore(store, sid);
  res.status(201).json({ design: copy });
});

router.delete('/:id', (req, res) => {
  const sid = getReqSessionId(req);
  const store = readStore(sid);
  const before = store.designs.length;
  store.designs = store.designs.filter((d) => d.id !== req.params.id);
  if (store.designs.length === before) {
    res.status(404).json({ error: 'Design not found.' });
    return;
  }
  writeStore(store, sid);
  res.json({ success: true });
});

export default router;
