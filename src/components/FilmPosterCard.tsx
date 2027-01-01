import { Film, Repeat } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StarDisplay } from './StarDisplay';
import type { LetterboxdReview } from '../types';

export const posterGrid = 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4';

/** Poster card; clicking it opens the Story editor with that log. */
export function FilmPosterCard({ entry }: { entry: LetterboxdReview }) {
  const navigate = useNavigate();
  const poster = entry.customPosterUrl || entry.posterUrl || entry.tmdbPosterUrl;
  const reviewed = entry.reviewText.trim().length > 0;
  return (
    <button
      type="button"
      onClick={() => navigate('/editor', { state: { fromReview: entry } })}
      aria-label={`Create a Story for ${entry.title}`}
      className="group min-w-0 text-left rounded-2xl border border-slate-800/90 bg-[#101622] overflow-hidden hover:border-[#00e054]/60 focus-visible:border-[#00e054] focus-visible:outline-none transition-colors"
    >
      <div className="relative aspect-[2/3] bg-[#090d14]">
        {poster ? (
          <img
            src={poster}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-700">
            <Film className="w-8 h-8" />
          </div>
        )}
        <span
          className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            reviewed ? 'bg-[#00e054] text-[#051209]' : 'bg-black/70 text-slate-300'
          }`}
        >
          {reviewed ? 'Reviewed' : 'Logged'}
        </span>
      </div>
      <div className="p-2.5 space-y-1">
        <div className="truncate text-sm font-semibold text-white" title={entry.title}>
          {entry.title}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
          <span>{entry.year ?? '—'}</span>
          <span className="truncate">{entry.watchedDate || entry.loggedDate || ''}</span>
          {entry.rewatch && <Repeat className="w-3 h-3 shrink-0 text-[#40bcf4]" aria-label="Rewatch" />}
        </div>
        <StarDisplay rating={entry.rating} />
      </div>
    </button>
  );
}

export function PosterSkeletons({ count = 12 }: { count?: number }) {
  return (
    <div className={posterGrid} aria-busy="true" aria-label="Loading films">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-2xl border border-slate-800/70 bg-[#101622] overflow-hidden animate-pulse">
          <div className="aspect-[2/3] bg-slate-800/60" />
          <div className="p-2.5 space-y-2">
            <div className="h-3 w-3/4 rounded bg-slate-800" />
            <div className="h-2.5 w-1/2 rounded bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}
