import {
  Canvas,
  Circle,
  FabricImage,
  FabricObject,
  FabricText,
  Gradient,
  Group,
  Line,
  Path,
  Rect,
  Shadow,
  Textbox,
} from 'fabric';
import type { FrameElementRole, StoryBackgroundConfig, StoryCardMeta } from '../types';

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;

export const CUSTOM_SERIALIZE_PROPS = [
  'frameId',
  'frameName',
  'frameRole',
  'frameMeta',
  'locked',
  'selectable',
  'evented',
  'hasControls',
  'lockMovementX',
  'lockMovementY',
  'lockRotation',
  'lockScalingX',
  'lockScalingY',
];

// Register custom properties on FabricObject v6 so toObject(), clone(), and loadFromJSON() preserve them
FabricObject.customProperties = CUSTOM_SERIALIZE_PROPS;

export interface FrameObjectMeta {
  rating?: number;
  starColor?: string;
  emptyColor?: string;
  showEmpty?: boolean;
  starSize?: number;
  starGap?: number;
  cornerRadius?: number;
  posterWidth?: number;
  posterHeight?: number;
  imageUrl?: string | null;
  initials?: string;
  brandStyle?: 'pill' | 'minimal' | 'stacked';
  brandColor?: string;
  storyCard?: StoryCardMeta;
}

export type FrameFabricObject = FabricObject & {
  frameId?: string;
  frameName?: string;
  frameRole?: FrameElementRole;
  frameMeta?: FrameObjectMeta;
  locked?: boolean;
};

export interface GradientPreset {
  id: string;
  name: string;
  colorStart: string;
  colorMid?: string;
  colorEnd: string;
  angle: number;
}

export const GRADIENT_PRESETS: GradientPreset[] = [
  {
    id: 'midnight-navy',
    name: 'Midnight Navy',
    colorStart: '#0b1220',
    colorMid: '#121e33',
    colorEnd: '#070a10',
    angle: 160,
  },
  {
    id: 'emerald-noir',
    name: 'Emerald Noir',
    colorStart: '#071b16',
    colorMid: '#0d1a24',
    colorEnd: '#080b12',
    angle: 150,
  },
  {
    id: 'criterion-slate',
    name: 'Criterion Slate',
    colorStart: '#181e29',
    colorMid: '#11151d',
    colorEnd: '#090b10',
    angle: 180,
  },
  {
    id: 'amber-dusk',
    name: 'Amber Dusk',
    colorStart: '#231510',
    colorMid: '#141722',
    colorEnd: '#090c12',
    angle: 155,
  },
  {
    id: 'velvet-crimson',
    name: 'Velvet Crimson',
    colorStart: '#240f19',
    colorMid: '#121322',
    colorEnd: '#080a11',
    angle: 165,
  },
  {
    id: 'obsidian-blue',
    name: 'Obsidian Blue',
    colorStart: '#0c1c30',
    colorMid: '#0d1424',
    colorEnd: '#06080d',
    angle: 145,
  },
];

export const DEFAULT_BACKGROUND: StoryBackgroundConfig = {
  type: 'gradient',
  gradientId: 'midnight-navy',
  colorStart: '#12161f',
  colorMid: '#0e131c',
  colorEnd: '#07090e',
  angle: 165,
  solidColor: '#0e141f',
  imageUrl: null,
  tripleImages: [null, null, null],
  triplePanX: [50, 50, 50],
  tripleGap: 6,
  imageBlur: 0,
  imagePositionX: 50,
  imagePositionY: 50,
  overlayOpacity: 0.14,
  overlayColor: '#06080d',
  vignette: true,
};

export function genFrameId(prefix = 'el'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function applyStudioControlStyle(obj: FabricObject, showHandles = true) {
  obj.set({
    hasBorders: showHandles,
    hasControls: showHandles,
    borderColor: 'rgba(0, 224, 84, 0.75)',
    cornerColor: '#ffffff',
    cornerStrokeColor: '#00e054',
    cornerStyle: 'circle',
    cornerSize: 16,
    touchCornerSize: 28,
    transparentCorners: false,
    borderScaleFactor: 1.8,
    padding: 6,
    rotatingPointOffset: 40,
  });
}

export function tagFrameObject<T extends FabricObject>(
  obj: T,
  role: FrameElementRole,
  name: string,
  meta?: FrameObjectMeta,
  existingId?: string
): T {
  const f = obj as unknown as FrameFabricObject;
  f.frameId = existingId || genFrameId(role);
  f.frameName = name;
  f.frameRole = role;
  if (meta) f.frameMeta = meta;
  if (f.locked === undefined) f.locked = false;
  applyStudioControlStyle(obj);
  return obj;
}

export function setObjectLocked(obj: FabricObject, locked: boolean) {
  const f = obj as FrameFabricObject;
  f.locked = locked;
  obj.set({
    lockMovementX: locked,
    lockMovementY: locked,
    lockScalingX: locked,
    lockScalingY: locked,
    lockRotation: locked,
    hasControls: !locked,
    selectable: !locked,
    evented: !locked,
  });
}

// Star SVG paths in 24x24 viewBox
const FULL_STAR_PATH =
  'M 12 2 L 15.09 8.26 L 22 9.27 L 17 14.14 L 18.18 21.02 L 12 17.77 L 5.82 21.02 L 7 14.14 L 2 9.27 L 8.91 8.26 Z';
const HALF_STAR_PATH =
  'M 12 2 L 8.91 8.26 L 2 9.27 L 7 14.14 L 5.82 21.02 L 12 17.77 Z';

export function createStarRatingGroup(opts: {
  rating: number;
  starColor?: string;
  emptyColor?: string;
  showEmpty?: boolean;
  starSize?: number;
  starGap?: number;
  left?: number;
  top?: number;
  originX?: 'left' | 'center' | 'right';
  originY?: 'top' | 'center' | 'bottom';
  existingId?: string;
  name?: string;
}): Group {
  const rating = Math.max(0, Math.min(5, Math.round(opts.rating * 2) / 2));
  const starColor = opts.starColor || '#00e054';
  const emptyColor = opts.emptyColor || '#2c3a4f';
  const showEmpty = opts.showEmpty !== false;
  const starSize = opts.starSize || 48;
  const starGap = opts.starGap ?? 10;

  const scale = starSize / 24;
  const items: FabricObject[] = [];
  const fullCount = Math.floor(rating);
  const hasHalf = rating - fullCount >= 0.5;
  const totalSlots = showEmpty ? 5 : fullCount + (hasHalf ? 1 : 0);

  for (let i = 0; i < totalSlots; i++) {
    const xOffset = i * (starSize + starGap);
    if (i < fullCount) {
      items.push(
        new Path(FULL_STAR_PATH, {
          fill: starColor,
          left: xOffset,
          top: 0,
          scaleX: scale,
          scaleY: scale,
          originX: 'left',
          originY: 'top',
        })
      );
    } else if (i === fullCount && hasHalf) {
      if (showEmpty) {
        items.push(
          new Path(FULL_STAR_PATH, {
            fill: emptyColor,
            left: xOffset,
            top: 0,
            scaleX: scale,
            scaleY: scale,
            originX: 'left',
            originY: 'top',
          })
        );
      }
      items.push(
        new Path(HALF_STAR_PATH, {
          fill: starColor,
          left: xOffset,
          top: 0,
          scaleX: scale,
          scaleY: scale,
          originX: 'left',
          originY: 'top',
        })
      );
    } else if (showEmpty) {
      items.push(
        new Path(FULL_STAR_PATH, {
          fill: emptyColor,
          left: xOffset,
          top: 0,
          scaleX: scale,
          scaleY: scale,
          originX: 'left',
          originY: 'top',
        })
      );
    }
  }

  // Fallback invisible rect if 0 stars and showEmpty=false
  if (items.length === 0) {
    items.push(new Rect({ width: starSize, height: starSize, fill: 'transparent' }));
  }

  const group = new Group(items, {
    left: opts.left ?? CANVAS_WIDTH / 2,
    top: opts.top ?? 960,
    originX: opts.originX ?? 'center',
    originY: opts.originY ?? 'center',
  });

  return tagFrameObject(
    group,
    'stars',
    opts.name || 'Star Rating',
    { rating, starColor, emptyColor, showEmpty, starSize, starGap },
    opts.existingId
  );
}

export function createLetterboxdBranding(opts?: {
  left?: number;
  top?: number;
  originX?: 'left' | 'center' | 'right';
  originY?: 'top' | 'center' | 'bottom';
  style?: 'classic' | 'pill' | 'minimal';
  textColor?: string;
  label?: string;
  existingId?: string;
}): Group {
  const style = opts?.style || 'classic';
  const textColor = opts?.textColor || '#ffffff';

  const items: FabricObject[] = [];

  if (style === 'classic') {
    // Matches the sleek "─── ON ───" + "●●● Letterboxd" floating mark
    items.push(
      new Rect({
        left: 0,
        top: 9,
        width: 112,
        height: 1.5,
        fill: 'rgba(255, 255, 255, 0.35)',
        originX: 'left',
        originY: 'top',
      }),
      new FabricText('ON', {
        left: 124,
        top: 0,
        fontFamily: 'Inter',
        fontSize: 16,
        fontWeight: '600',
        charSpacing: 160,
        fill: 'rgba(255, 255, 255, 0.78)',
        originX: 'left',
        originY: 'top',
      }),
      new Rect({
        left: 170,
        top: 9,
        width: 112,
        height: 1.5,
        fill: 'rgba(255, 255, 255, 0.35)',
        originX: 'left',
        originY: 'top',
      }),
      new Circle({
        left: 18,
        top: 34,
        radius: 12,
        fill: '#ff8000',
        originX: 'left',
        originY: 'top',
      }),
      new Circle({
        left: 39,
        top: 34,
        radius: 12,
        fill: '#00e054',
        originX: 'left',
        originY: 'top',
      }),
      new Circle({
        left: 60,
        top: 34,
        radius: 12,
        fill: '#40bcf4',
        originX: 'left',
        originY: 'top',
      }),
      new FabricText('Letterboxd', {
        left: 93,
        top: 28,
        fontFamily: 'DM Sans',
        fontSize: 32,
        fontWeight: '700',
        fill: textColor,
        originX: 'left',
        originY: 'top',
      })
    );
  } else {
    const label = opts?.label || 'REVIEWED ON LETTERBOXD';
    if (style === 'pill') {
      items.push(
        new Rect({
          left: 0,
          top: 0,
          width: 390,
          height: 54,
          rx: 27,
          ry: 27,
          fill: 'rgba(15, 23, 36, 0.78)',
          stroke: 'rgba(148, 163, 184, 0.25)',
          strokeWidth: 1.5,
          originX: 'left',
          originY: 'top',
        })
      );
    }

    const dotY = style === 'pill' ? 17 : 4;
    const dotStartX = style === 'pill' ? 24 : 0;

    items.push(
      new Circle({ left: dotStartX, top: dotY, radius: 10, fill: '#ff8000', originX: 'left', originY: 'top' }),
      new Circle({ left: dotStartX + 16, top: dotY, radius: 10, fill: '#00e054', originX: 'left', originY: 'top' }),
      new Circle({ left: dotStartX + 32, top: dotY, radius: 10, fill: '#40bcf4', originX: 'left', originY: 'top' }),
      new FabricText(label, {
        left: dotStartX + 64,
        top: style === 'pill' ? 18 : 5,
        fontFamily: 'Space Grotesk',
        fontSize: 16,
        fontWeight: '700',
        charSpacing: 140,
        fill: textColor,
        originX: 'left',
        originY: 'top',
      })
    );
  }

  const group = new Group(items, {
    left: opts?.left ?? CANVAS_WIDTH / 2,
    top: opts?.top ?? 1140,
    originX: opts?.originX ?? 'center',
    originY: opts?.originY ?? 'center',
    shadow: new Shadow({
      color: 'rgba(0, 0, 0, 0.55)',
      blur: 14,
      offsetX: 0,
      offsetY: 4,
    }),
  });

  return tagFrameObject(
    group,
    'branding',
    'Letterboxd Branding',
    { brandStyle: style === 'classic' ? 'minimal' : style, brandColor: textColor },
    opts?.existingId
  );
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function renderRoundedPosterDataUrl(
  imageUrl: string,
  targetW: number,
  targetH: number,
  cornerRadius: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const dpr = 2;
      const cw = Math.round(targetW * dpr);
      const ch = Math.round(targetH * dpr);
      const cr = Math.round(cornerRadius * dpr);

      const offscreen = document.createElement('canvas');
      offscreen.width = cw;
      offscreen.height = ch;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        reject(new Error('2D context unavailable'));
        return;
      }

      ctx.save();
      drawRoundedRectPath(ctx, 0, 0, cw, ch, cr);
      ctx.clip();

      const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const drawX = (cw - drawW) / 2;
      const drawY = (ch - drawH) / 2;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();

      // Subtle glass rim highlight
      ctx.save();
      drawRoundedRectPath(ctx, 1, 1, cw - 2, ch - 2, Math.max(0, cr - 1));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      resolve(offscreen.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Failed to load poster image'));
    img.src = imageUrl;
  });
}

async function renderCircularAvatarDataUrl(imageUrl: string, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const dpr = 2;
      const dim = Math.round(size * dpr);
      const offscreen = document.createElement('canvas');
      offscreen.width = dim;
      offscreen.height = dim;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        reject(new Error('2D context unavailable'));
        return;
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(dim / 2, dim / 2, dim / 2 - 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      const scale = Math.max(dim / img.naturalWidth, dim / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      ctx.drawImage(img, (dim - drawW) / 2, (dim - drawH) / 2, drawW, drawH);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(dim / 2, dim / 2, dim / 2 - 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      resolve(offscreen.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Failed to load avatar image'));
    img.src = imageUrl;
  });
}

export async function createPosterElement(opts: {
  posterUrl: string | null;
  movieTitle?: string;
  movieYear?: string;
  left: number;
  top: number;
  width: number;
  height: number;
  cornerRadius?: number;
  existingId?: string;
}): Promise<FabricObject> {
  const cornerRadius = opts.cornerRadius ?? 14;

  if (opts.posterUrl) {
    try {
      const croppedUrl = await renderRoundedPosterDataUrl(
        opts.posterUrl,
        opts.width,
        opts.height,
        cornerRadius
      );
      const img = await FabricImage.fromURL(croppedUrl, { crossOrigin: 'anonymous' });
      img.set({
        left: opts.left,
        top: opts.top,
        originX: 'center',
        originY: 'center',
        scaleX: opts.width / (img.width || opts.width),
        scaleY: opts.height / (img.height || opts.height),
        shadow: new Shadow({
          color: 'rgba(0, 0, 0, 0.65)',
          blur: 40,
          offsetX: 0,
          offsetY: 18,
        }),
      });

      return tagFrameObject(
        img,
        'poster',
        'Movie Poster',
        {
          imageUrl: opts.posterUrl,
          cornerRadius,
          posterWidth: opts.width,
          posterHeight: opts.height,
        },
        opts.existingId
      );
    } catch {
      // Fall through to stylized placeholder
    }
  }

  // Stylized cinematic poster placeholder when no poster image is loaded yet
  const bg = new Rect({
    width: opts.width,
    height: opts.height,
    rx: cornerRadius,
    ry: cornerRadius,
    fill: new Gradient({
      type: 'linear',
      coords: { x1: 0, y1: 0, x2: opts.width, y2: opts.height },
      colorStops: [
        { offset: 0, color: '#1a2436' },
        { offset: 0.55, color: '#101827' },
        { offset: 1, color: '#0a121d' },
      ],
    }),
    stroke: 'rgba(0, 224, 84, 0.35)',
    strokeWidth: 2,
    originX: 'center',
    originY: 'center',
  });

  const innerFrame = new Rect({
    width: opts.width - 36,
    height: opts.height - 36,
    rx: Math.max(8, cornerRadius - 6),
    ry: Math.max(8, cornerRadius - 6),
    fill: 'transparent',
    stroke: 'rgba(255, 255, 255, 0.08)',
    strokeWidth: 1.5,
    originX: 'center',
    originY: 'center',
  });

  const dot1 = new Circle({ left: -24, top: -opts.height * 0.24, radius: 9, fill: '#ff8000', originX: 'center', originY: 'center' });
  const dot2 = new Circle({ left: 0, top: -opts.height * 0.24, radius: 9, fill: '#00e054', originX: 'center', originY: 'center' });
  const dot3 = new Circle({ left: 24, top: -opts.height * 0.24, radius: 9, fill: '#40bcf4', originX: 'center', originY: 'center' });

  const titleLabel = new Textbox((opts.movieTitle || 'FILM POSTER').toUpperCase(), {
    width: opts.width - 72,
    left: 0,
    top: 0,
    fontFamily: 'Playfair Display',
    fontSize: Math.max(24, Math.min(40, opts.width * 0.095)),
    fontWeight: '700',
    fill: '#f1f5f9',
    textAlign: 'center',
    originX: 'center',
    originY: 'center',
  });

  const subLabel = new FabricText(opts.movieYear ? `MOTION PICTURE • ${opts.movieYear}` : 'SELECT FILM IN TMDB', {
    left: 0,
    top: opts.height * 0.28,
    fontFamily: 'JetBrains Mono',
    fontSize: Math.max(12, Math.min(16, opts.width * 0.035)),
    fill: '#94a3b8',
    charSpacing: 100,
    originX: 'center',
    originY: 'center',
  });

  const group = new Group([bg, innerFrame, dot1, dot2, dot3, titleLabel, subLabel], {
    left: opts.left,
    top: opts.top,
    originX: 'center',
    originY: 'center',
    shadow: new Shadow({
      color: 'rgba(0, 0, 0, 0.55)',
      blur: 40,
      offsetX: 0,
      offsetY: 20,
    }),
  });

  return tagFrameObject(
    group,
    'poster',
    'Movie Poster',
    { imageUrl: null, cornerRadius, posterWidth: opts.width, posterHeight: opts.height },
    opts.existingId
  );
}

export async function createAvatarElement(opts: {
  avatarUrl: string | null;
  username: string;
  left: number;
  top: number;
  size?: number;
  existingId?: string;
}): Promise<FabricObject> {
  const size = opts.size || 80;

  if (opts.avatarUrl) {
    try {
      const circularUrl = await renderCircularAvatarDataUrl(opts.avatarUrl, size);
      const img = await FabricImage.fromURL(circularUrl, { crossOrigin: 'anonymous' });
      img.set({
        left: opts.left,
        top: opts.top,
        originX: 'center',
        originY: 'center',
        scaleX: size / (img.width || size),
        scaleY: size / (img.height || size),
        shadow: new Shadow({
          color: 'rgba(0, 0, 0, 0.55)',
          blur: 16,
          offsetX: 0,
          offsetY: 6,
        }),
      });
      return tagFrameObject(img, 'avatar', 'Profile Picture', { imageUrl: opts.avatarUrl }, opts.existingId);
    } catch {
      // Fallback to monogram avatar
    }
  }

  const initial = (opts.username.replace(/^@/, '').trim()[0] || 'F').toUpperCase();
  const circle = new Circle({
    radius: size / 2,
    fill: new Gradient({
      type: 'linear',
      coords: { x1: 0, y1: 0, x2: size, y2: size },
      colorStops: [
        { offset: 0, color: '#00e054' },
        { offset: 1, color: '#0d9488' },
      ],
    }),
    stroke: 'rgba(255,255,255,0.28)',
    strokeWidth: 2.5,
    originX: 'center',
    originY: 'center',
  });

  const letter = new FabricText(initial, {
    fontFamily: 'Syne',
    fontSize: size * 0.46,
    fontWeight: '700',
    fill: '#04120a',
    originX: 'center',
    originY: 'center',
  });

  const group = new Group([circle, letter], {
    left: opts.left,
    top: opts.top,
    originX: 'center',
    originY: 'center',
    shadow: new Shadow({
      color: 'rgba(0, 0, 0, 0.55)',
      blur: 16,
      offsetX: 0,
      offsetY: 6,
    }),
  });

  return tagFrameObject(group, 'avatar', 'Profile Picture', { imageUrl: null, initials: initial }, opts.existingId);
}

const ARABIC_RE = /[\u0600-\u06FF]/;

/**
 * Creates a single unified Story Card Group containing:
 * Poster + Overlapping Circular Avatar + Movie Title + Stars + ON Letterboxd + Review Text.
 * All elements move, scale, and rotate together as ONE cohesive element, centered cleanly.
 */
export async function createStoryCardGroup(
  meta: StoryCardMeta,
  opts?: {
    left?: number;
    top?: number;
    existingId?: string;
    name?: string;
  }
): Promise<Group> {
  const posterW = 360;
  const posterH = 540;
  const showPoster = meta.showPoster !== false;
  const items: FabricObject[] = [];

  // 1. Movie Poster centered at (0, 0) inside the card coordinate space
  if (showPoster) {
    const poster = await createPosterElement({
      posterUrl: meta.posterUrl,
      movieTitle: meta.movieTitle,
      movieYear: meta.movieYear,
      left: 0,
      top: 0,
      width: posterW,
      height: posterH,
      cornerRadius: 14,
    });
    items.push(poster);
  }

  // 2. Circular Profile Picture overlapping the exact top-center edge of the poster
  if (meta.showAvatar) {
    const avatar = await createAvatarElement({
      avatarUrl: meta.avatarUrl,
      username: meta.username || 'cinephile',
      left: 0,
      top: showPoster ? -posterH / 2 : -180,
      size: 82,
    });
    items.push(avatar);
  }

  let cursorY = showPoster ? posterH / 2 + 28 : meta.showAvatar ? -118 : -140;

  // Optional Username handle
  if (meta.showUsername && meta.username.trim()) {
    const handleText = `@${meta.username.replace(/^@+/, '').trim()}`;
    const userObj = new Textbox(handleText, {
      left: 0,
      top: cursorY,
      width: 420,
      fontFamily: 'Space Grotesk',
      fontSize: 24,
      fontWeight: '600',
      fill: 'rgba(241, 245, 249, 0.88)',
      textAlign: 'center',
      originX: 'center',
      originY: 'top',
      shadow: new Shadow({
        color: 'rgba(0, 0, 0, 0.72)',
        blur: 14,
        offsetX: 0,
        offsetY: 2,
      }),
    });
    items.push(userObj);
    cursorY += userObj.calcTextHeight() + 14;
  }

  // 3. Movie Title centered below poster
  if (meta.showTitle && meta.movieTitle.trim()) {
    const titleFont =
      ARABIC_RE.test(meta.movieTitle) && meta.fontFamily === 'DM Sans'
        ? 'Cairo'
        : meta.fontFamily || 'DM Sans';
    const titleObj = new Textbox(meta.movieTitle.trim(), {
      left: 0,
      top: cursorY,
      width: 560,
      fontFamily: titleFont,
      fontSize: meta.titleFontSize || 38,
      fontWeight: '700',
      fill: meta.textColor || '#ffffff',
      textAlign: 'center',
      lineHeight: 1.14,
      originX: 'center',
      originY: 'top',
      shadow: new Shadow({
        color: 'rgba(0, 0, 0, 0.72)',
        blur: 16,
        offsetX: 0,
        offsetY: 3,
      }),
    });
    items.push(titleObj);
    cursorY += titleObj.calcTextHeight() + 14;
  }

  // Optional Release Year
  if (meta.showYear && meta.movieYear.trim()) {
    const yearObj = new Textbox(meta.movieYear.trim(), {
      left: 0,
      top: cursorY,
      width: 240,
      fontFamily: 'JetBrains Mono',
      fontSize: 22,
      fontWeight: '500',
      charSpacing: 140,
      fill: 'rgba(226, 232, 240, 0.85)',
      textAlign: 'center',
      originX: 'center',
      originY: 'top',
      shadow: new Shadow({
        color: 'rgba(0, 0, 0, 0.72)',
        blur: 14,
        offsetX: 0,
        offsetY: 2,
      }),
    });
    items.push(yearObj);
    cursorY += yearObj.calcTextHeight() + 14;
  }

  // 4. Star Rating centered below title
  if (meta.showStars && meta.rating > 0) {
    const starSize = 38;
    const starsObj = createStarRatingGroup({
      rating: meta.rating,
      starColor: meta.starColor || '#00e054',
      showEmpty: meta.showEmptyStars,
      starSize,
      starGap: 6,
      left: 0,
      top: cursorY,
      originX: 'center',
      originY: 'top',
    });
    starsObj.set({
      shadow: new Shadow({
        color: 'rgba(0, 0, 0, 0.55)',
        blur: 12,
        offsetX: 0,
        offsetY: 3,
      }),
    });
    items.push(starsObj);
    cursorY += starSize + 24;
  }

  // 5. Minimal "─── ON ───" + "●●● Letterboxd" mark
  if (meta.showBranding) {
    const brandObj = createLetterboxdBranding({
      left: 0,
      top: cursorY,
      originX: 'center',
      originY: 'top',
      style: 'classic',
      textColor: meta.textColor || '#ffffff',
    });
    items.push(brandObj);
    cursorY += 74 + 26;
  }

  // 6. Centered Review Text below Letterboxd mark
  if (meta.showReview) {
    const textContent = meta.reviewText.trim() || 'Write your review in the Inspector...';
    const reviewFont =
      ARABIC_RE.test(textContent) && meta.fontFamily === 'DM Sans'
        ? 'Cairo'
        : meta.fontFamily || 'DM Sans';
    const reviewObj = new Textbox(`“${textContent}”`, {
      left: 0,
      top: cursorY,
      width: 580,
      fontFamily: reviewFont,
      fontSize: meta.reviewFontSize || 28,
      fontWeight: '400',
      fill: meta.textColor || '#f8fafc',
      textAlign: 'center',
      lineHeight: 1.45,
      originX: 'center',
      originY: 'top',
      shadow: new Shadow({
        color: 'rgba(0, 0, 0, 0.85)',
        blur: 18,
        offsetX: 0,
        offsetY: 4,
      }),
    });
    items.push(reviewObj);
  }

  // Safety fallback if user toggled every single item OFF
  if (items.length === 0) {
    items.push(
      new Rect({
        width: 240,
        height: 80,
        rx: 12,
        ry: 12,
        fill: 'rgba(255,255,255,0.06)',
        stroke: 'rgba(255,255,255,0.2)',
        strokeDashArray: [8, 6],
        originX: 'center',
        originY: 'center',
      })
    );
  }

  const group = new Group(items, {
    left: opts?.left ?? CANVAS_WIDTH / 2,
    top: opts?.top ?? CANVAS_HEIGHT / 2,
    originX: 'center',
    originY: 'center',
  });

  return tagFrameObject(
    group,
    'story-card',
    opts?.name || 'Story Card',
    { storyCard: structuredClone(meta) },
    opts?.existingId
  );
}

export function createDecorativeElement(
  kind: 'divider' | 'quote-mark' | 'glass-card' | 'film-strip' | 'corner-frame' | 'pill-badge',
  accentColor = '#00e054'
): FabricObject {
  switch (kind) {
    case 'divider': {
      const line = new Rect({
        left: CANVAS_WIDTH / 2,
        top: CANVAS_HEIGHT / 2,
        width: 320,
        height: 4,
        rx: 2,
        ry: 2,
        fill: accentColor,
        opacity: 0.75,
        originX: 'center',
        originY: 'center',
      });
      return tagFrameObject(line, 'decoration', 'Accent Divider');
    }
    case 'quote-mark': {
      const q = new Textbox('“', {
        left: 160,
        top: 1120,
        width: 140,
        fontFamily: 'Playfair Display',
        fontSize: 180,
        fontWeight: '700',
        fill: accentColor,
        opacity: 0.35,
        originX: 'center',
        originY: 'center',
      });
      return tagFrameObject(q, 'decoration', 'Quote Accent');
    }
    case 'glass-card': {
      const card = new Rect({
        left: CANVAS_WIDTH / 2,
        top: 1320,
        width: 900,
        height: 420,
        rx: 32,
        ry: 32,
        fill: 'rgba(13, 20, 33, 0.72)',
        stroke: 'rgba(255, 255, 255, 0.14)',
        strokeWidth: 2,
        originX: 'center',
        originY: 'center',
      });
      return tagFrameObject(card, 'card', 'Glass Card Backdrop', { cornerRadius: 32 });
    }
    case 'film-strip': {
      const items: FabricObject[] = [
        new Rect({
          left: 0,
          top: 0,
          width: 920,
          height: 36,
          fill: 'rgba(255,255,255,0.06)',
          rx: 6,
          ry: 6,
          originX: 'left',
          originY: 'top',
        }),
      ];
      for (let i = 0; i < 18; i++) {
        items.push(
          new Rect({
            left: 16 + i * 50,
            top: 9,
            width: 24,
            height: 18,
            rx: 4,
            ry: 4,
            fill: 'rgba(148, 163, 184, 0.25)',
            originX: 'left',
            originY: 'top',
          })
        );
      }
      const g = new Group(items, {
        left: CANVAS_WIDTH / 2,
        top: 160,
        originX: 'center',
        originY: 'center',
      });
      return tagFrameObject(g, 'decoration', 'Film Sprocket Bar');
    }
    case 'corner-frame': {
      const frame = new Rect({
        left: CANVAS_WIDTH / 2,
        top: CANVAS_HEIGHT / 2,
        width: 960,
        height: 1740,
        rx: 28,
        ry: 28,
        fill: 'transparent',
        stroke: 'rgba(255, 255, 255, 0.18)',
        strokeWidth: 2,
        originX: 'center',
        originY: 'center',
      });
      return tagFrameObject(frame, 'decoration', 'Cinema Border Frame', { cornerRadius: 28 });
    }
    case 'pill-badge': {
      const bg = new Rect({
        left: 0,
        top: 0,
        width: 230,
        height: 50,
        rx: 25,
        ry: 25,
        fill: 'rgba(0, 224, 84, 0.16)',
        stroke: accentColor,
        strokeWidth: 1.5,
        originX: 'center',
        originY: 'center',
      });
      const txt = new FabricText('NOW WATCHING', {
        fontFamily: 'JetBrains Mono',
        fontSize: 16,
        fontWeight: '600',
        charSpacing: 120,
        fill: accentColor,
        originX: 'center',
        originY: 'center',
      });
      const g = new Group([bg, txt], {
        left: CANVAS_WIDTH / 2,
        top: 180,
        originX: 'center',
        originY: 'center',
      });
      return tagFrameObject(g, 'decoration', 'Cinema Badge');
    }
  }
}

function buildLinearGradient(config: StoryBackgroundConfig): Gradient<'linear'> {
  const rad = ((config.angle - 90) * Math.PI) / 180;
  const cx = CANVAS_WIDTH / 2;
  const cy = CANVAS_HEIGHT / 2;
  const len = Math.sqrt(CANVAS_WIDTH * CANVAS_WIDTH + CANVAS_HEIGHT * CANVAS_HEIGHT) / 2;
  const x1 = cx - Math.cos(rad) * len;
  const y1 = cy - Math.sin(rad) * len;
  const x2 = cx + Math.cos(rad) * len;
  const y2 = cy + Math.sin(rad) * len;

  const stops = config.colorMid
    ? [
        { offset: 0, color: config.colorStart },
        { offset: 0.52, color: config.colorMid },
        { offset: 1, color: config.colorEnd },
      ]
    : [
        { offset: 0, color: config.colorStart },
        { offset: 1, color: config.colorEnd },
      ];

  return new Gradient({
    type: 'linear',
    coords: { x1, y1, x2, y2 },
    colorStops: stops,
  });
}

async function renderCompositedBackdropDataUrl(config: StoryBackgroundConfig): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const offscreen = document.createElement('canvas');
      offscreen.width = CANVAS_WIDTH;
      offscreen.height = CANVAS_HEIGHT;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        reject(new Error('2D context unavailable'));
        return;
      }

      // Base dark fill
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Cover scaling + focal point pan (0..100%) + overscan when blurred so edges don't bleed
      const overscan = config.imageBlur > 0 ? config.imageBlur * 3 : 0;
      const targetW = CANVAS_WIDTH + overscan * 2;
      const targetH = CANVAS_HEIGHT + overscan * 2;
      const scale = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const posX = Math.max(0, Math.min(100, config.imagePositionX ?? 50)) / 100;
      const posY = Math.max(0, Math.min(100, config.imagePositionY ?? 50)) / 100;
      const drawX = (CANVAS_WIDTH - drawW) * posX;
      const drawY = (CANVAS_HEIGHT - drawH) * posY;

      ctx.save();
      if (config.imageBlur > 0) {
        ctx.filter = `blur(${config.imageBlur}px)`;
      }
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();

      // Subtle color dim overlay
      if (config.overlayOpacity > 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(0.95, config.overlayOpacity));
        ctx.fillStyle = config.overlayColor || '#06080d';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.restore();
      }

      // Subtle edge vignette for legibility while keeping film still crisp
      if (config.vignette) {
        const radGrad = ctx.createRadialGradient(
          CANVAS_WIDTH * 0.55,
          CANVAS_HEIGHT * 0.45,
          360,
          CANVAS_WIDTH / 2,
          CANVAS_HEIGHT / 2,
          1280
        );
        radGrad.addColorStop(0, 'rgba(0,0,0,0)');
        radGrad.addColorStop(1, 'rgba(4,6,10,0.52)');
        ctx.fillStyle = radGrad;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      resolve(offscreen.toDataURL('image/jpeg', 0.94));
    };
    img.onerror = () => reject(new Error('Failed to load background image'));
    img.src = config.imageUrl || '';
  });
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

async function renderTripleBackdropDataUrl(config: StoryBackgroundConfig): Promise<string> {
  const offscreen = document.createElement('canvas');
  offscreen.width = CANVAS_WIDTH;
  offscreen.height = CANVAS_HEIGHT;
  const ctx = offscreen.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');

  // Crisp cinema black gutter/base
  ctx.fillStyle = '#06080d';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const slots = config.tripleImages || [null, null, null];
  const pans = config.triplePanX || [50, 50, 50];
  const gap = Math.max(0, Math.min(32, config.tripleGap ?? 6));
  const baseSlotH = Math.floor((CANVAS_HEIGHT - gap * 2) / 3);

  const loaded = await Promise.all(
    slots.map((url) => (url ? loadHtmlImage(url).catch(() => null) : Promise.resolve(null)))
  );

  for (let i = 0; i < 3; i++) {
    const slotY = i * (baseSlotH + gap);
    const slotH = i === 2 ? CANVAS_HEIGHT - slotY : baseSlotH;
    const img = loaded[i];

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, slotY, CANVAS_WIDTH, slotH);
    ctx.clip();

    if (img) {
      const overscan = config.imageBlur > 0 ? config.imageBlur * 2.5 : 0;
      const targetW = CANVAS_WIDTH + overscan * 2;
      const targetH = slotH + overscan * 2;
      const scale = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const panX = Math.max(0, Math.min(100, pans[i] ?? 50)) / 100;
      const drawX = (CANVAS_WIDTH - drawW) * panX;
      const drawY = slotY + (slotH - drawH) / 2;

      if (config.imageBlur > 0) {
        ctx.filter = `blur(${config.imageBlur}px)`;
      }
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.filter = 'none';
    } else {
      // Sleek dark placeholder frame when slot is empty
      const grad = ctx.createLinearGradient(0, slotY, CANVAS_WIDTH, slotY + slotH);
      grad.addColorStop(0, i % 2 === 0 ? '#111827' : '#0d1422');
      grad.addColorStop(1, '#090d16');
      ctx.fillStyle = grad;
      ctx.fillRect(0, slotY, CANVAS_WIDTH, slotH);

      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, slotY + 24, CANVAS_WIDTH - 48, slotH - 48);

      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`FRAME ${i + 1} — PICK BACKDROP`, CANVAS_WIDTH / 2, slotY + slotH / 2);
    }

    ctx.restore();
  }

  // Optional dim overlay
  if (config.overlayOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(0.92, config.overlayOpacity));
    ctx.fillStyle = config.overlayColor || '#06080d';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.restore();
  }

  // Optional subtle vignette
  if (config.vignette) {
    const radGrad = ctx.createRadialGradient(
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2,
      380,
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2,
      1280
    );
    radGrad.addColorStop(0, 'rgba(0,0,0,0)');
    radGrad.addColorStop(1, 'rgba(4,6,10,0.48)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  return offscreen.toDataURL('image/jpeg', 0.94);
}

export async function applyCanvasBackground(
  canvas: Canvas,
  config: StoryBackgroundConfig
): Promise<void> {
  if (config.type === 'triple') {
    try {
      const dataUrl = await renderTripleBackdropDataUrl(config);
      const bgImg = await FabricImage.fromURL(dataUrl, { crossOrigin: 'anonymous' });
      bgImg.set({
        left: 0,
        top: 0,
        originX: 'left',
        originY: 'top',
        selectable: false,
        evented: false,
      });
      canvas.backgroundColor = '#06080d';
      canvas.backgroundImage = bgImg;
      canvas.requestRenderAll();
      return;
    } catch {
      // fall through
    }
  }

  if (config.type === 'image' && config.imageUrl) {
    try {
      const dataUrl = await renderCompositedBackdropDataUrl(config);
      const bgImg = await FabricImage.fromURL(dataUrl, { crossOrigin: 'anonymous' });
      bgImg.set({
        left: 0,
        top: 0,
        originX: 'left',
        originY: 'top',
        selectable: false,
        evented: false,
      });
      canvas.backgroundColor = '#090d16';
      canvas.backgroundImage = bgImg;
      canvas.requestRenderAll();
      return;
    } catch {
      // Fall back to gradient if backdrop image fails
    }
  }

  canvas.backgroundImage = undefined;
  if (config.type === 'solid') {
    canvas.backgroundColor = config.solidColor || '#0e141f';
  } else {
    canvas.backgroundColor = buildLinearGradient(config);
  }
  canvas.requestRenderAll();
}

// Magnetic Alignment Snap Guides Controller
export interface GuideLine {
  orientation: 'vertical' | 'horizontal';
  position: number;
}

export function attachSnapGuides(
  canvas: Canvas,
  isEnabled: () => boolean,
  setActiveGuides: (guides: GuideLine[]) => void
) {
  const SNAP_THRESHOLD = 10;

  const handleMoving = (e: { target?: FabricObject }) => {
    const target = e.target;
    if (!target || !isEnabled()) {
      setActiveGuides([]);
      return;
    }

    const guides: GuideLine[] = [];
    const targetCenter = target.getCenterPoint();
    const targetBounds = target.getBoundingRect();

    const vTargets = [CANVAS_WIDTH / 2, 72, CANVAS_WIDTH - 72];
    const hTargets = [CANVAS_HEIGHT / 2, 180, CANVAS_HEIGHT - 180];

    for (const other of canvas.getObjects()) {
      if (other === target || !other.visible) continue;
      const oc = other.getCenterPoint();
      const ob = other.getBoundingRect();
      vTargets.push(oc.x, ob.left, ob.left + ob.width);
      hTargets.push(oc.y, ob.top, ob.top + ob.height);
    }

    let snappedX = false;
    for (const vx of vTargets) {
      if (Math.abs(targetCenter.x - vx) < SNAP_THRESHOLD) {
        const dx = vx - targetCenter.x;
        target.set('left', (target.left || 0) + dx);
        guides.push({ orientation: 'vertical', position: vx });
        snappedX = true;
        break;
      }
      if (!snappedX && Math.abs(targetBounds.left - vx) < SNAP_THRESHOLD) {
        const dx = vx - targetBounds.left;
        target.set('left', (target.left || 0) + dx);
        guides.push({ orientation: 'vertical', position: vx });
        snappedX = true;
        break;
      }
      if (!snappedX && Math.abs(targetBounds.left + targetBounds.width - vx) < SNAP_THRESHOLD) {
        const dx = vx - (targetBounds.left + targetBounds.width);
        target.set('left', (target.left || 0) + dx);
        guides.push({ orientation: 'vertical', position: vx });
        snappedX = true;
        break;
      }
    }

    let snappedY = false;
    for (const hy of hTargets) {
      if (Math.abs(targetCenter.y - hy) < SNAP_THRESHOLD) {
        const dy = hy - targetCenter.y;
        target.set('top', (target.top || 0) + dy);
        guides.push({ orientation: 'horizontal', position: hy });
        snappedY = true;
        break;
      }
      if (!snappedY && Math.abs(targetBounds.top - hy) < SNAP_THRESHOLD) {
        const dy = hy - targetBounds.top;
        target.set('top', (target.top || 0) + dy);
        guides.push({ orientation: 'horizontal', position: hy });
        snappedY = true;
        break;
      }
      if (!snappedY && Math.abs(targetBounds.top + targetBounds.height - hy) < SNAP_THRESHOLD) {
        const dy = hy - (targetBounds.top + targetBounds.height);
        target.set('top', (target.top || 0) + dy);
        guides.push({ orientation: 'horizontal', position: hy });
        snappedY = true;
        break;
      }
    }

    if (snappedX || snappedY) {
      target.setCoords();
    }
    setActiveGuides(guides);
  };

  const clearGuides = () => setActiveGuides([]);

  canvas.on('object:moving', handleMoving);
  canvas.on('object:modified', clearGuides);
  canvas.on('mouse:up', clearGuides);

  return () => {
    canvas.off('object:moving', handleMoving);
    canvas.off('object:modified', clearGuides);
    canvas.off('mouse:up', clearGuides);
  };
}

// Re-export Line so callers can build custom lines if needed
export { Line };
