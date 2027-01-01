import { useEffect, useState } from 'react';
import { X, Film, Clock, Star, Users, Building2, Sparkles, Loader2, Check, Image as ImageIcon, Rows3 } from 'lucide-react';
import { api } from '../lib/api';
import { StarDisplay } from './StarDisplay';
import type { TmdbMovieDetail } from '../types';

export interface TmdbStoryLaunchOptions {
  posterUrl: string | null;
  backdropUrl: string | null;
  rating: number;
  reviewText: string;
  layout: 'single' | 'triple';
}

interface TmdbMovieModalProps {
  movieId: number | null;
  onClose: () => void;
  onCreateStory: (movie: TmdbMovieDetail, options: TmdbStoryLaunchOptions) => void;
  ctaLabel?: string;
}

export function TmdbMovieModal({
  movieId,
  onClose,
  onCreateStory,
  ctaLabel = 'Create Story',
}: TmdbMovieModalProps) {
  const [movie, setMovie] = useState<TmdbMovieDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPoster, setSelectedPoster] = useState<string | null>(null);
  const [selectedBackdrop, setSelectedBackdrop] = useState<string | null>(null);
  const [userRating, setUserRating] = useState<number>(4.5);
  const [userReview, setUserReview] = useState<string>('');
  const [layout, setLayout] = useState<'single' | 'triple'>('single');

  useEffect(() => {
    if (!movieId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setUserRating(4.5);
    setUserReview('');
    setLayout('single');
    api
      .getTmdbMovie(movieId)
      .then((data) => {
        if (cancelled) return;
        setMovie(data);
        setSelectedPoster(data.posterUrl);
        setSelectedBackdrop(data.backdropUrl);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load movie details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [movieId]);

  if (!movieId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-800 bg-[#101622] shadow-2xl overflow-hidden">
        {loading && (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin text-[#00e054]" />
            <span className="text-sm">Fetching film metadata from TMDB...</span>
          </div>
        )}

        {!loading && error && (
          <div className="p-8 text-center space-y-4">
            <p className="text-rose-300 text-sm">{error}</p>
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-white hover:bg-slate-700"
            >
              Close
            </button>
          </div>
        )}

        {!loading && movie && (
          <>
            {/* Hero Backdrop Header */}
            <div className="relative h-56 sm:h-64 shrink-0 overflow-hidden bg-[#080c13]">
              {selectedBackdrop && (
                <img
                  src={selectedBackdrop}
                  alt={movie.title}
                  className="h-full w-full object-cover opacity-55"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#101622] via-[#101622]/55 to-transparent" />
              <button
                onClick={onClose}
                className="absolute top-4 right-4 rounded-full bg-black/60 p-2 text-slate-200 hover:bg-black/85 hover:text-white transition-colors"
                aria-label="Close movie details"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-4 left-6 right-6 flex items-end gap-5">
                {selectedPoster ? (
                  <img
                    src={selectedPoster}
                    alt={movie.title}
                    className="h-36 w-24 sm:h-40 sm:w-28 rounded-lg object-cover shadow-2xl border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="h-36 w-24 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                    <Film className="w-8 h-8 text-slate-500" />
                  </div>
                )}

                <div className="min-w-0 pb-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 mb-1">
                    {movie.releaseYear && (
                      <span className="font-mono font-semibold text-[#00e054]">{movie.releaseYear}</span>
                    )}
                    {movie.runtime && (
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <Clock className="w-3.5 h-3.5" /> {movie.runtime} min
                      </span>
                    )}
                    {movie.voteAverage !== null && (
                      <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                        <Star className="w-3.5 h-3.5 fill-amber-400" /> {movie.voteAverage} TMDB
                      </span>
                    )}
                  </div>
                  <h2 className="font-['Playfair_Display'] text-2xl sm:text-3xl font-bold text-white truncate">
                    {movie.title}
                  </h2>
                  {movie.directors.length > 0 && (
                    <p className="text-xs sm:text-sm text-slate-300 mt-1">
                      Directed by{' '}
                      <span className="font-medium text-white">
                        {movie.directors.map((d) => d.name).join(', ')}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="overflow-y-auto p-6 space-y-6">
              {movie.tagline && (
                <p className="font-['Playfair_Display'] italic text-slate-300 text-base border-l-2 border-[#00e054] pl-3.5">
                  “{movie.tagline}”
                </p>
              )}

              {movie.genres.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {movie.genres.map((g) => (
                    <span
                      key={g}
                      className="rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1 text-xs text-slate-200"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              {movie.overview && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Synopsis
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{movie.overview}</p>
                </div>
              )}

              {/* Cast */}
              {movie.cast.length > 0 && (
                <div>
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                    <Users className="w-3.5 h-3.5" /> Cast
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {movie.cast.slice(0, 8).map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center gap-2.5 rounded-xl border border-slate-800/80 bg-[#0b0f17]/70 p-2"
                      >
                        {c.profileUrl ? (
                          <img
                            src={c.profileUrl}
                            alt={c.name}
                            className="h-9 w-9 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-400 shrink-0">
                            {c.name.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">{c.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">{c.character}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Production Info */}
              {(movie.productionCompanies.length > 0 || movie.productionCountries.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-800/80 bg-[#0b0f17]/60 p-4">
                  <div>
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      <Building2 className="w-3.5 h-3.5" /> Production
                    </h4>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {movie.productionCompanies.map((p) => p.name).join(' • ') || 'N/A'}
                    </p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Countries & Release
                    </h4>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {movie.productionCountries.join(', ') || 'N/A'}
                      {movie.releaseDate ? ` — Released ${movie.releaseDate}` : ''}
                    </p>
                  </div>
                </div>
              )}

              {/* Quick Mobile Story Setup: Rate + Review + Layout */}
              <div className="rounded-2xl border border-[#00e054]/25 bg-[#0b0f17]/90 p-4 space-y-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#00e054]">
                  Your Story Rating &amp; Review
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>Your Rating</span>
                      <StarDisplay rating={userRating} size="sm" showNumeric />
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="5"
                      step="0.5"
                      value={userRating}
                      onChange={(e) => setUserRating(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-300">Layout</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setLayout('single')}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium ${
                          layout === 'single'
                            ? 'border-[#00e054] bg-[#00e054]/15 text-[#00e054]'
                            : 'border-slate-800 bg-[#101622] text-slate-400'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5" /> Single
                      </button>
                      <button
                        type="button"
                        onClick={() => setLayout('triple')}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium ${
                          layout === 'triple'
                            ? 'border-[#00e054] bg-[#00e054]/15 text-[#00e054]'
                            : 'border-slate-800 bg-[#101622] text-slate-400'
                        }`}
                      >
                        <Rows3 className="w-3.5 h-3.5" /> 3-Frame
                      </button>
                    </div>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={userReview}
                  onChange={(e) => setUserReview(e.target.value)}
                  placeholder="Optional: write your review or short thought for the Story..."
                  className="w-full rounded-xl border border-slate-800 bg-[#101622] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none resize-none"
                />
              </div>

              {/* Poster Selection */}
              {movie.posters.length > 1 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Select Poster Artwork ({movie.posters.length})
                  </h3>
                  <div className="flex gap-2.5 overflow-x-auto pb-2">
                    {movie.posters.map((p) => {
                      const active = selectedPoster === p.fullUrl;
                      return (
                        <button
                          key={p.filePath}
                          type="button"
                          onClick={() => setSelectedPoster(p.fullUrl)}
                          className={`relative shrink-0 h-28 w-20 rounded-lg overflow-hidden border-2 transition-all ${
                            active
                              ? 'border-[#00e054] ring-2 ring-[#00e054]/30 scale-[1.02]'
                              : 'border-transparent opacity-75 hover:opacity-100'
                          }`}
                        >
                          {p.thumbUrl && (
                            <img src={p.thumbUrl} alt="Poster option" loading="lazy" className="h-full w-full object-cover" />
                          )}
                          {active && (
                            <span className="absolute top-1 right-1 rounded-full bg-[#00e054] p-0.5 text-[#06110a]">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Backdrop Selection */}
              {movie.backdrops.length > 1 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Select Backdrop Still ({movie.backdrops.length})
                  </h3>
                  <div className="flex gap-2.5 overflow-x-auto pb-2">
                    {movie.backdrops.map((b) => {
                      const active = selectedBackdrop === b.fullUrl;
                      return (
                        <button
                          key={b.filePath}
                          type="button"
                          onClick={() => setSelectedBackdrop(b.fullUrl)}
                          className={`relative shrink-0 h-20 w-36 rounded-lg overflow-hidden border-2 transition-all ${
                            active
                              ? 'border-[#00e054] ring-2 ring-[#00e054]/30'
                              : 'border-transparent opacity-75 hover:opacity-100'
                          }`}
                        >
                          {b.thumbUrl && (
                            <img src={b.thumbUrl} alt="Backdrop option" loading="lazy" className="h-full w-full object-cover" />
                          )}
                          {active && (
                            <span className="absolute top-1 right-1 rounded-full bg-[#00e054] p-0.5 text-[#06110a]">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-800/80 bg-[#0c111b] px-6 py-4 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateStory(movie, {
                    posterUrl: selectedPoster,
                    backdropUrl: selectedBackdrop,
                    rating: userRating,
                    reviewText: userReview.trim(),
                    layout,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#00e054] px-5 py-2 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] shadow-lg shadow-[#00e054]/20 transition-all"
              >
                <Sparkles className="w-4 h-4" />
                {ctaLabel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
