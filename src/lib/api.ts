import type {
  LetterboxdReview,
  StoryDesign,
  StoryDesignSummary,
  TmdbMovieDetail,
  TmdbMovieSummary,
  TmdbStatus,
  UserSettings,
} from '../types';

export interface FoundProfile {
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  recentCount: number;
  recentTitles: string[];
  replaces: string | null;
  notice: string;
}

export interface ImportJob {
  id: string;
  source: 'rss' | 'export';
  label: string;
  status: 'running' | 'completed' | 'partial' | 'failed';
  found: number;
  added: number;
  updated: number;
  warnings: string[];
  error: string | null;
  createdAt: string;
}

export interface ProfileOverview {
  profile: { username: string; displayName: string; bio: string | null; avatarUrl: string | null } | null;
  stats?: { entries: number; reviews: number; diary: number; films: number };
  jobs?: ImportJob[];
  recentReviews?: LetterboxdReview[];
  hasExport?: boolean;
  notice?: string;
}

export interface LibraryPageData {
  items: LetterboxdReview[];
  total: number;
  page: number;
  pages: number;
  years: number[];
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string; tmdbConfigured: boolean }>('/api/health'),

  // Profile & library
  lookupProfile: (username: string) =>
    request<FoundProfile>('/api/profile/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    }),

  confirmProfile: (username: string, replace = false) =>
    request<{ success: boolean; job: ImportJob }>('/api/profile/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, replace }),
    }),

  getProfileOverview: () => request<ProfileOverview>('/api/profile'),

  getLibrary: (query: string) => request<LibraryPageData>(`/api/profile/films?${query}`),

  // Letterboxd
  getReviews: (params?: {
    search?: string;
    hasReview?: string;
    minRating?: number | '';
    sort?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.hasReview) qs.set('hasReview', params.hasReview);
    if (params?.minRating !== undefined && params.minRating !== '') {
      qs.set('minRating', String(params.minRating));
    }
    if (params?.sort) qs.set('sort', params.sort);
    const query = qs.toString();
    return request<{
      reviews: LetterboxdReview[];
      totalCount: number;
      withReviewCount: number;
      lastImportAt: string | null;
      lastImportFiles: string[];
    }>(`/api/letterboxd/reviews${query ? `?${query}` : ''}`);
  },

  importLetterboxd: (files: File[], mode: 'merge' | 'replace' = 'merge') => {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    formData.append('mode', mode);
    return request<{
      success: boolean;
      job: ImportJob;
      filesProcessed: string[];
      stats: { totalEntries: number; withReviews: number; withRatings: number; rewatches: number };
      profileDetected: { username?: string; displayName?: string } | null;
      totalStored: number;
    }>('/api/letterboxd/import', {
      method: 'POST',
      body: formData,
    });
  },

  fetchLetterboxdUser: (
    username: string,
    mode: 'merge' | 'replace' = 'replace',
    avatarUrl?: string
  ) =>
    request<{
      success: boolean;
      job: ImportJob;
      username: string;
      displayName: string;
      profileUrl: string;
      settings: UserSettings;
      stats: { totalEntries: number; withReviews: number; withRatings: number; rewatches: number };
      totalStored: number;
    }>('/api/letterboxd/fetch-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, mode, avatarUrl }),
    }),

  disconnectLetterboxd: (clearReviews = true) =>
    request<{ success: boolean; settings: UserSettings }>('/api/letterboxd/disconnect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearReviews }),
    }),

  getExtensionHandoff: (id: string) =>
    request<{
      handoff: {
        id: string;
        username: string;
        displayName: string;
        avatarUrl: string | null;
        movieTitle: string;
        movieYear: string;
        rating: number | null;
        reviewText: string;
        posterUrl: string | null;
        backdropUrl: string | null;
        tmdbMovieId: number | null;
        letterboxdUri: string | null;
      };
    }>(`/api/letterboxd/extension-handoff/${id}`),

  createManualReview: (payload: {
    title: string;
    year?: number | null;
    rating?: number | null;
    reviewText?: string;
    watchedDate?: string;
    rewatch?: boolean;
  }) =>
    request<{ review: LetterboxdReview }>('/api/letterboxd/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteReview: (id: string) =>
    request<{ success: boolean }>(`/api/letterboxd/reviews/${id}`, { method: 'DELETE' }),

  clearReviews: () =>
    request<{ success: boolean }>('/api/letterboxd/reviews', { method: 'DELETE' }),

  enrichReviewPosters: (ids: string[]) =>
    request<{
      updated: Record<
        string,
        {
          posterUrl: string | null;
          customPosterUrl: string | null;
          tmdbPosterUrl: string | null;
          posterSource: 'letterboxd-custom' | 'letterboxd' | 'tmdb' | 'manual' | null;
          tmdbMovieId: number | null;
        }
      >;
    }>('/api/letterboxd/enrich-posters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    }),

  setReviewPoster: (id: string, posterUrl: string | null) =>
    request<{ review: LetterboxdReview }>(`/api/letterboxd/reviews/${id}/poster`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ posterUrl }),
    }),

  // TMDB
  getTmdbStatus: () => request<TmdbStatus>('/api/tmdb/status'),

  searchTmdb: (query: string, year?: string, page = 1) => {
    const qs = new URLSearchParams({ query, page: String(page) });
    if (year) qs.set('year', year);
    return request<{
      page: number;
      totalPages: number;
      totalResults: number;
      results: TmdbMovieSummary[];
    }>(`/api/tmdb/search?${qs.toString()}`);
  },

  getTmdbTrending: () => request<{ results: TmdbMovieSummary[] }>('/api/tmdb/trending'),

  getTmdbMovie: (id: number) => request<TmdbMovieDetail>(`/api/tmdb/movie/${id}`),

  // Designs
  getDesigns: () => request<{ designs: StoryDesignSummary[] }>('/api/designs'),

  getDesign: (id: string) => request<{ design: StoryDesign }>(`/api/designs/${id}`),

  createDesign: (payload: Record<string, unknown>) =>
    request<{ design: StoryDesign }>('/api/designs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateDesign: (id: string, payload: Record<string, unknown>) =>
    request<{ design: StoryDesign }>(`/api/designs/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  duplicateDesign: (id: string) =>
    request<{ design: StoryDesign }>(`/api/designs/${id}/duplicate`, { method: 'POST' }),

  deleteDesign: (id: string) =>
    request<{ success: boolean }>(`/api/designs/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () =>
    request<{
      settings: UserSettings;
      stats: { reviewsCount: number; writtenReviewsCount: number; designsCount: number };
      tmdb: TmdbStatus;
    }>('/api/settings'),

  updateSettings: (payload: Partial<UserSettings>) =>
    request<{ settings: UserSettings }>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  saveTmdbCredential: (credential: string) =>
    request<{ success: boolean; tmdb: TmdbStatus }>('/api/settings/tmdb', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    }),

  removeTmdbCredential: () =>
    request<{ success: boolean; tmdb: TmdbStatus }>('/api/settings/tmdb', {
      method: 'DELETE',
    }),

  // Image uploads (avatar, custom background, custom poster)
  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return request<{ url: string; filename: string; size: number }>('/api/uploads', {
      method: 'POST',
      body: formData,
    });
  },

  uploadImageFromUrl: (url: string) =>
    request<{ url: string; filename: string; size: number }>('/api/uploads/from-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }),
};
