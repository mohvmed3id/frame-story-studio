import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Camera, Info, Loader2, RefreshCw, Upload } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { FilmPosterCard, PosterSkeletons, posterGrid } from '../components/FilmPosterCard';
import { LetterboxdImportModal } from '../components/LetterboxdImportModal';
import { useToast } from '../components/Toast';
import { useUser } from '../context/UserContext';
import { api, type ProfileOverview } from '../lib/api';

const statusStyle = {
  completed: 'text-[#00e054]',
  partial: 'text-amber-300',
  failed: 'text-rose-300',
  running: 'text-[#40bcf4]',
};

export function ProfilePage() {
  const { notify } = useToast();
  const { refreshUser, uploadProfileAvatar } = useUser();
  const [data, setData] = useState<ProfileOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.getProfileOverview());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your profile.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async (username: string) => {
    setRefreshing(true);
    try {
      const res = await api.fetchLetterboxdUser(username, 'merge');
      notify(`${res.job.added} new and ${res.job.updated} updated entries.`, 'success');
      await refreshUser();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Refresh failed.', 'error');
    } finally {
      await load();
      setRefreshing(false);
    }
  };

  if (data && !data.profile) return <Navigate to="/connect" replace />;
  const profile = data?.profile;

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 space-y-8 flex-1">
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-400" />
            {error}
            <button type="button" onClick={load} className="underline">
              Try again
            </button>
          </div>
        )}

        {!data && !error && (
          <>
            <div className="h-40 rounded-3xl bg-[#101622] animate-pulse" />
            <PosterSkeletons count={6} />
          </>
        )}

        {profile && data.stats && (
          <>
            <section className="rounded-3xl border border-slate-800 bg-gradient-to-br from-[#141d2c] to-[#101622] p-5 sm:p-7 flex flex-col sm:flex-row gap-5 sm:items-center">
              <label className="relative w-24 h-24 shrink-0 cursor-pointer group" title="Upload a profile picture">
                <ProfileAvatar src={profile.avatarUrl} name={profile.displayName} sizeClass="h-24 w-24" textSizeClass="text-3xl" />
                <span className="absolute bottom-0 right-0 rounded-full border border-slate-700 bg-[#0b0f17] p-1.5 group-hover:border-[#00e054]">
                  <Camera className="w-3.5 h-3.5 text-[#00e054]" />
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  aria-label="Upload a profile picture"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    await uploadProfileAvatar(file);
                    load();
                  }}
                />
              </label>
              <div className="flex-1 min-w-0">
                <h1 className="font-['Playfair_Display'] text-3xl font-bold text-white break-words">{profile.displayName}</h1>
                <a
                  href={`https://letterboxd.com/${profile.username}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-sm text-[#00e054] hover:underline"
                >
                  @{profile.username}
                </a>
                <p className="mt-2 text-sm text-slate-400 max-w-xl">
                  {profile.bio || 'No biography yet. It comes from profile.csv in your export.'}
                </p>
              </div>
              <div className="flex sm:flex-col gap-2">
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => refresh(profile.username)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-4 py-2.5 text-sm font-semibold text-[#051209] hover:bg-[#1ef26d] disabled:opacity-40"
                >
                  {refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium hover:bg-slate-800"
                >
                  <Upload className="w-4 h-4" />
                  Import export
                </button>
              </div>
            </section>

            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Films', data.stats.films],
                ['Reviews', data.stats.reviews],
                ['Diary entries', data.stats.diary],
                ['All entries', data.stats.entries],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-slate-800 bg-[#101622] p-4">
                  <div className="font-mono text-2xl font-bold text-white">{value}</div>
                  <div className="text-xs text-slate-400">{label} imported</div>
                </div>
              ))}
            </section>

            {!data.hasExport && (
              <div className="flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
                <Info className="w-5 h-5 shrink-0 text-amber-300" />
                <p>
                  <strong>Your history is not complete.</strong> {data.notice} Get it from{' '}
                  <a href="https://letterboxd.com/settings/data/" target="_blank" rel="noreferrer" className="underline">
                    letterboxd.com/settings/data
                  </a>
                  .
                </p>
              </div>
            )}

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">Recent reviews</h2>
                <Link to="/library" className="inline-flex items-center gap-1 text-sm text-[#00e054] hover:underline">
                  Film library <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              {data.recentReviews!.length ? (
                <div className={posterGrid}>
                  {data.recentReviews!.map((e) => (
                    <FilmPosterCard key={e.id} entry={e} />
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
                  No written reviews imported yet.
                </p>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-white">Import history</h2>
              <ul className="divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-[#101622]">
                {data.jobs!.length === 0 && <li className="p-4 text-sm text-slate-400">No imports yet.</li>}
                {data.jobs!.map((job) => (
                  <li key={job.id} className="p-4 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className={`font-semibold capitalize ${statusStyle[job.status]}`}>{job.status}</span>
                    <span className="text-slate-300 break-all">
                      {job.source === 'rss' ? `Public feed @${job.label}` : job.label}
                    </span>
                    <span className="text-slate-500">
                      {new Date(job.createdAt).toLocaleString()}
                      {job.status !== 'failed' && ` · ${job.found} found, ${job.added} new, ${job.updated} updated`}
                    </span>
                    {(job.status === 'failed' || job.status === 'partial') && (
                      <button
                        type="button"
                        disabled={refreshing}
                        onClick={() => (job.source === 'rss' ? refresh(job.label) : setImportOpen(true))}
                        className="ml-auto text-[#00e054] underline disabled:opacity-40"
                      >
                        {job.source === 'rss' ? 'Retry' : 'Upload again'}
                      </button>
                    )}
                    {(job.error || job.status === 'partial') && (
                      <p className="w-full text-xs text-slate-400">{job.error || job.warnings.join(' ')}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
      <LetterboxdImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          refreshUser();
          load();
        }}
      />
    </div>
  );
}
