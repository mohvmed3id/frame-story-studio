import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, AtSign, Check, Info, Loader2, Search, Upload } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { LetterboxdImportModal } from '../components/LetterboxdImportModal';
import { useToast } from '../components/Toast';
import { useUser } from '../context/UserContext';
import { api, type FoundProfile } from '../lib/api';

function cleanUsername(raw: string): string {
  const fromUrl = raw.trim().match(/letterboxd\.com\/([A-Za-z0-9_-]+)/i)?.[1];
  return (fromUrl ?? raw.trim().replace(/^@+/, '').replace(/\/+$/, '')).toLowerCase();
}

export function ConnectPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { refreshUser } = useUser();
  const [input, setInput] = useState('');
  const [found, setFound] = useState<FoundProfile | null>(null);
  const [busy, setBusy] = useState<'find' | 'confirm' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    const username = cleanUsername(input);
    setFound(null);
    if (!/^[a-z0-9_-]{1,40}$/.test(username)) {
      setError('Use letters, numbers, underscores or hyphens, or paste your profile link.');
      return;
    }
    setError(null);
    setBusy('find');
    try {
      setFound(await api.lookupProfile(username));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not look up that profile.');
    } finally {
      setBusy(null);
    }
  };

  const confirm = async () => {
    if (!found) return;
    if (found.replaces && !window.confirm(`Replace the library of @${found.replaces} with @${found.username}?`)) return;
    setBusy('confirm');
    setError(null);
    try {
      const { job } = await api.confirmProfile(found.username, Boolean(found.replaces));
      await refreshUser();
      notify(`Imported ${job.added} new entries from @${found.username}.`, 'success');
      navigate('/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col">
      <Navbar />
      <main className="relative flex-1 w-full max-w-xl mx-auto px-4 py-10 sm:py-16 space-y-6">
        <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-64 -translate-x-1/2 rounded-full bg-[#00e054]/10 blur-[110px]" />
        <div className="relative text-center space-y-3">
          <h1 className="font-['Playfair_Display'] text-3xl sm:text-5xl font-bold text-white">
            Find your Letterboxd profile
          </h1>
          <p className="text-sm sm:text-base text-slate-400">
            No password. FRAME reads only your public feed and the files you upload.
          </p>
        </div>

        <form onSubmit={find} className="relative space-y-3" noValidate>
          <label htmlFor="lb-username" className="sr-only">
            Letterboxd username
          </label>
          <div className="relative">
            <AtSign className="w-5 h-5 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              id="lb-username"
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setFound(null);
                setError(null);
              }}
              placeholder="Letterboxd username"
              aria-invalid={Boolean(error)}
              className="w-full rounded-2xl border border-slate-700 bg-[#101622] pl-12 pr-4 py-4 text-base text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy !== null || !input.trim()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#00e054] px-5 py-4 text-base font-semibold text-[#051209] hover:bg-[#1ef26d] disabled:opacity-40 shadow-lg shadow-[#00e054]/20"
          >
            {busy === 'find' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
            Find my profile
          </button>
        </form>

        {error && (
          <div role="alert" className="flex gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {busy === 'find' && (
          <div className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-[#101622] p-5 animate-pulse">
            <div className="h-16 w-16 rounded-full bg-slate-800" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 rounded bg-slate-800" />
              <div className="h-3 w-1/3 rounded bg-slate-800" />
            </div>
          </div>
        )}

        {found && (
          <section className="relative rounded-2xl border border-[#00e054]/30 bg-[#101622] p-5 space-y-4 animate-fade-up">
            <div className="flex items-center gap-4">
              <ProfileAvatar src={found.avatarUrl} name={found.displayName} sizeClass="h-16 w-16" textSizeClass="text-2xl" />
              <div className="min-w-0">
                <h2 className="truncate text-xl font-bold text-white">{found.displayName}</h2>
                <a
                  href={`https://letterboxd.com/${found.username}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-sm text-[#00e054] hover:underline"
                >
                  @{found.username}
                </a>
              </div>
            </div>
            {found.bio && <p className="text-sm text-slate-300">{found.bio}</p>}
            <p className="text-sm text-slate-400">
              {found.recentCount
                ? `${found.recentCount} recent entries, including ${found.recentTitles.join(', ')}.`
                : 'This profile has no recent film activity in its feed.'}
            </p>
            <div className="flex gap-2 rounded-xl bg-[#0b0f17] p-3 text-xs text-slate-400">
              <Info className="w-4 h-4 shrink-0 text-[#40bcf4]" />
              <span>{found.notice}</span>
            </div>
            <button
              type="button"
              onClick={confirm}
              disabled={busy !== null}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-5 py-3 text-sm font-semibold text-[#051209] hover:bg-[#1ef26d] disabled:opacity-40"
            >
              {busy === 'confirm' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {busy === 'confirm' ? 'Importing…' : 'Yes, this is me'}
            </button>
          </section>
        )}

        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="relative mx-auto flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <Upload className="w-4 h-4" />
          Upload your Letterboxd export instead
        </button>
      </main>
      <LetterboxdImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          refreshUser();
        }}
      />
    </div>
  );
}
