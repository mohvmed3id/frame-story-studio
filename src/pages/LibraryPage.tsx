import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ChevronLeft, ChevronRight, Film, Search } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { FilmPosterCard, PosterSkeletons, posterGrid } from '../components/FilmPosterCard';
import { api, type LibraryPageData } from '../lib/api';

const control =
  'rounded-xl border border-slate-800 bg-[#101622] px-3 py-2.5 text-sm text-slate-200 focus:border-[#00e054] focus:outline-none';

export function LibraryPage() {
  // Filters live in the URL so that Back returns to the same page of results.
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const get = (key: string) => params.get(key) ?? '';
  const [search, setSearch] = useState(get('search'));
  const [data, setData] = useState<LibraryPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const set = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace: key === 'search' }
    );

  useEffect(() => {
    if (search === get('search')) return;
    const timer = setTimeout(() => set('search', search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let stale = false;
    setLoading(true);
    setError(null);
    api
      .getLibrary(query)
      .then(async (page) => {
        if (stale) return;
        setData(page);
        setLoading(false);
        // Posters the sources did not include are filled from TMDB.
        const missing = page.items.filter((e) => !e.posterUrl).map((e) => e.id);
        for (let i = 0; i < missing.length && !stale; i += 12) {
          const { updated } = await api.enrichReviewPosters(missing.slice(i, i + 12));
          if (stale) return;
          setData((prev) =>
            prev && {
              ...prev,
              items: prev.items.map((e) =>
                updated[e.id]?.posterUrl ? { ...e, posterUrl: updated[e.id].posterUrl } : e
              ),
            }
          );
        }
      })
      .catch((err) => {
        if (stale) return;
        setError(err instanceof Error ? err.message : 'Could not load the library.');
        setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [query, attempt]);

  const filtered = ['search', 'rating', 'year', 'kind'].some((k) => params.has(k));

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 space-y-5 flex-1">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h1 className="font-['Playfair_Display'] text-3xl sm:text-4xl font-bold text-white">Film library</h1>
          {data && <p className="text-sm text-slate-400 font-mono">{data.total} entries</p>}
        </div>

        <div role="tablist" aria-label="Entry type" className="flex gap-1.5 overflow-x-auto">
          {[
            ['', 'All'],
            ['reviewed', 'Reviewed'],
            ['logged', 'Logged only'],
          ].map(([value, label]) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={get('kind') === value}
              onClick={() => set('kind', value)}
              className={`rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap border ${
                get('kind') === value
                  ? 'border-[#00e054]/40 bg-[#00e054]/15 text-[#00e054]'
                  : 'border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 md:flex gap-2">
          <div className="relative col-span-3 md:flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by film title"
              aria-label="Search by film title"
              className={`${control} w-full pl-10`}
            />
          </div>
          <select aria-label="Rating" value={get('rating')} onChange={(e) => set('rating', e.target.value)} className={control}>
            <option value="">Any rating</option>
            {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((r) => (
              <option key={r} value={r}>
                {r} ★
              </option>
            ))}
            <option value="none">Unrated</option>
          </select>
          <select aria-label="Release year" value={get('year')} onChange={(e) => set('year', e.target.value)} className={control}>
            <option value="">Any year</option>
            {data?.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select aria-label="Sort" value={get('sort')} onChange={(e) => set('sort', e.target.value)} className={control}>
            <option value="">Newest</option>
            <option value="oldest">Oldest</option>
          </select>
        </div>

        {error ? (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-400" />
            {error}
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="underline">
              Try again
            </button>
          </div>
        ) : loading ? (
          <PosterSkeletons />
        ) : data && data.items.length ? (
          <>
            <div className={posterGrid}>
              {data.items.map((e) => (
                <FilmPosterCard key={e.id} entry={e} />
              ))}
            </div>
            <nav aria-label="Pages" className="flex items-center justify-center gap-3 pt-2 text-sm">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => set('page', String(data.page - 1))}
                className={`${control} inline-flex items-center gap-1 disabled:opacity-30`}
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <span className="font-mono text-slate-400">
                {data.page} / {data.pages}
              </span>
              <button
                type="button"
                disabled={data.page >= data.pages}
                onClick={() => set('page', String(data.page + 1))}
                className={`${control} inline-flex items-center gap-1 disabled:opacity-30`}
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </nav>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-800 p-12 text-center space-y-3">
            <Film className="w-8 h-8 mx-auto text-slate-600" />
            <p className="text-sm text-slate-400">
              {filtered ? 'No films match these filters.' : 'Your library is empty.'}
            </p>
            {filtered ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setParams({});
                }}
                className="text-sm text-[#00e054] underline"
              >
                Clear filters
              </button>
            ) : (
              <Link to="/connect" className="text-sm text-[#00e054] underline">
                Connect your Letterboxd profile
              </Link>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
