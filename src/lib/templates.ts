import { Canvas } from 'fabric';
import type { StoryBackgroundConfig, StoryCardMeta, StorySeedData } from '../types';
import {
  applyCanvasBackground,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  createStoryCardGroup,
  DEFAULT_BACKGROUND,
} from './fabricHelpers';

export const DEFAULT_SEED_DATA: StorySeedData = {
  movieTitle: 'Never After Dark',
  movieYear: '2024',
  director: '',
  rating: 5,
  reviewText: '',
  watchedDate: '',
  username: 'cinephile',
  avatarUrl: null,
  posterUrl: null,
  backdropUrl: null,
  starColor: '#00e054',
  showBranding: true,
};

export function seedToStoryCardMeta(seed: StorySeedData): StoryCardMeta {
  return {
    movieTitle: seed.movieTitle || 'Movie Title',
    movieYear: seed.movieYear || '',
    rating: seed.rating ?? 5,
    starColor: seed.starColor || '#00e054',
    showEmptyStars: false,
    reviewText: seed.reviewText || '',
    posterUrl: seed.posterUrl || null,
    avatarUrl: seed.avatarUrl || null,
    username: seed.username || 'cinephile',
    fontFamily: 'DM Sans',
    titleFontSize: 38,
    reviewFontSize: 28,
    textColor: '#ffffff',
    showPoster: true,
    showAvatar: true,
    showUsername: false,
    showTitle: true,
    showYear: false,
    showStars: true,
    showBranding: seed.showBranding !== false,
    showReview: Boolean(seed.reviewText && seed.reviewText.trim().length > 0),
  };
}

/**
 * Builds the centered, unified Story Card layout on a full-bleed movie backdrop:
 * - Poster + Avatar + Movie Title + Stars + ON Letterboxd + Review Text move together as ONE centered element.
 * - Defaults to dead-center of the 1080 x 1920 canvas (x = 540, y = 960).
 */
export async function buildSimpleStoryCanvas(
  canvas: Canvas,
  seed: StorySeedData,
  anchor: 'left' | 'center' | 'right' = 'center'
): Promise<StoryBackgroundConfig> {
  canvas.clear();

  const hasRealBackdrop = Boolean(seed.backdropUrl);
  const fallbackPosterBackdrop = !hasRealBackdrop && Boolean(seed.posterUrl);

  const bgConfig: StoryBackgroundConfig = {
    ...DEFAULT_BACKGROUND,
    type: hasRealBackdrop || fallbackPosterBackdrop ? 'image' : 'gradient',
    imageUrl: seed.backdropUrl || seed.posterUrl || null,
    imageBlur: hasRealBackdrop ? 0 : fallbackPosterBackdrop ? 18 : 0,
    imagePositionX: 50,
    imagePositionY: 50,
    overlayOpacity: hasRealBackdrop ? 0.14 : fallbackPosterBackdrop ? 0.42 : 0,
    vignette: true,
  };

  await applyCanvasBackground(canvas, bgConfig);

  const centerX = anchor === 'left' ? 320 : anchor === 'right' ? 760 : CANVAS_WIDTH / 2;
  const cardMeta = seedToStoryCardMeta(seed);

  const storyCard = await createStoryCardGroup(cardMeta, {
    left: centerX,
    top: CANVAS_HEIGHT / 2,
    name: 'Story Card',
  });

  canvas.add(storyCard);
  canvas.discardActiveObject();
  canvas.renderAll();

  return bgConfig;
}
