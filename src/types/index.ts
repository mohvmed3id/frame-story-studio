export type PosterSource = 'letterboxd-custom' | 'letterboxd' | 'tmdb' | 'manual';

export interface LetterboxdReview {
  id: string;
  title: string;
  year: number | null;
  rating: number | null;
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

export interface TmdbStatus {
  configured: boolean;
  locked?: boolean;
  authMode: 'bearer' | 'api_key' | 'none';
  source: 'env_local' | 'env' | 'none';
  maskedHint: string | null;
}

export interface TmdbMovieSummary {
  id: number;
  title: string;
  originalTitle: string;
  releaseDate: string | null;
  releaseYear: string;
  overview: string;
  posterPath: string | null;
  posterUrl: string | null;
  backdropPath: string | null;
  backdropUrl: string | null;
  voteAverage: number | null;
  voteCount: number;
}

export interface TmdbMovieDetail extends TmdbMovieSummary {
  tagline: string;
  runtime: number | null;
  status: string;
  genres: string[];
  directors: Array<{ id: number; name: string; profileUrl: string | null }>;
  writers: Array<{ id: number; name: string; job: string }>;
  cast: Array<{ id: number; name: string; character: string; profileUrl: string | null }>;
  productionCompanies: Array<{ id: number; name: string; originCountry: string }>;
  productionCountries: string[];
  posters: Array<{ filePath: string; lang?: string | null; thumbUrl: string | null; fullUrl: string | null }>;
  backdrops: Array<{ filePath: string; lang?: string | null; thumbUrl: string | null; fullUrl: string | null }>;
}

export interface StoryBackgroundConfig {
  type: 'gradient' | 'solid' | 'image' | 'triple';
  gradientId?: string;
  colorStart: string;
  colorEnd: string;
  colorMid?: string;
  angle: number;
  solidColor: string;
  imageUrl: string | null;
  tripleImages?: [string | null, string | null, string | null];
  triplePanX?: [number, number, number];
  tripleGap?: number;
  imageBlur: number;
  imagePositionX?: number; // 0 to 100 (horizontal focal pan)
  imagePositionY?: number; // 0 to 100 (vertical focal pan)
  overlayOpacity: number;
  overlayColor: string;
  vignette: boolean;
}

export interface StoryDesignSummary {
  id: string;
  title: string;
  templateId: string;
  movieTitle: string;
  movieYear: string;
  rating: number | null;
  reviewId: string | null;
  tmdbMovieId: number | null;
  thumbnailDataUrl: string | null;
  backgroundConfig: Partial<StoryBackgroundConfig>;
  createdAt: string;
  updatedAt: string;
}

export interface StoryDesign extends StoryDesignSummary {
  canvasJson: Record<string, unknown>;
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

export type FrameElementRole =
  | 'story-card'
  | 'poster'
  | 'avatar'
  | 'username'
  | 'title'
  | 'year'
  | 'stars'
  | 'review'
  | 'branding'
  | 'director'
  | 'custom-text'
  | 'decoration'
  | 'card';

export interface StoryCardMeta {
  movieTitle: string;
  movieYear: string;
  rating: number;
  starColor: string;
  showEmptyStars: boolean;
  reviewText: string;
  posterUrl: string | null;
  avatarUrl: string | null;
  username: string;
  fontFamily: string;
  titleFontSize: number;
  reviewFontSize: number;
  textColor: string;
  showPoster: boolean;
  showAvatar: boolean;
  showUsername: boolean;
  showTitle: boolean;
  showYear: boolean;
  showStars: boolean;
  showBranding: boolean;
  showReview: boolean;
}

export interface EditorLayerItem {
  frameId: string;
  name: string;
  role: FrameElementRole;
  type: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
  zIndex: number;
}

export interface StorySeedData {
  movieTitle: string;
  movieYear: string;
  director: string;
  rating: number;
  reviewText: string;
  watchedDate: string;
  username: string;
  avatarUrl: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  starColor: string;
  showBranding: boolean;
  reviewId?: string | null;
  tmdbMovieId?: number | null;
}
