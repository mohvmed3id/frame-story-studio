import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  User,
  KeyRound,
  Upload,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Save,
  Loader2,
  ShieldCheck,
  ExternalLink,
  Sliders,
  AtSign,
  Search,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { LetterboxdImportModal } from '../components/LetterboxdImportModal';
import { useToast } from '../components/Toast';
import { useUser } from '../context/UserContext';
import { api } from '../lib/api';
import type { TmdbStatus, UserSettings } from '../types';

const STAR_SWATCHES = ['#00e054', '#f5c518', '#ff8000', '#40bcf4', '#ffffff', '#f43f5e'];

export function SettingsPage() {
  const { notify } = useToast();
  const { refreshUser } = useUser();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [stats, setStats] = useState({ reviewsCount: 0, writtenReviewsCount: 0, designsCount: 0 });
  const [tmdb, setTmdb] = useState<TmdbStatus | null>(null);

  // TMDB credential form
  const [tmdbInput, setTmdbInput] = useState('');
  const [tmdbSaving, setTmdbSaving] = useState(false);
  const [lbUsernameInput, setLbUsernameInput] = useState('');
  const [lbFetching, setLbFetching] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarFetchingLb, setAvatarFetchingLb] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getSettings();
      setSettings(data.settings);
      setStats(data.stats);
      setTmdb(data.tmdb);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load settings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      await refreshUser();
      notify('Studio preferences saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings) return;
    setAvatarUploading(true);
    try {
      const uploaded = await api.uploadImage(file);
      const res = await api.updateSettings({ avatarUrl: uploaded.url });
      setSettings(res.settings);
      await refreshUser();
      notify('Profile picture updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Avatar upload failed.', 'error');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleFetchLbAvatar = async () => {
    if (!settings?.username) return;
    setAvatarFetchingLb(true);
    try {
      const res = await api.fetchLetterboxdAvatar(settings.username, true);
      if (res.ok && res.proxiedAvatarUrl) {
        setSettings({ ...settings, avatarUrl: res.proxiedAvatarUrl });
        await refreshUser();
        notify(`Loaded Letterboxd avatar for @${res.username}.`, 'success');
      } else {
        notify(
          res.reason ||
            'Could not auto-fetch avatar from Letterboxd (blocked or not set). Upload a photo manually instead.',
          'info'
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Avatar lookup failed.', 'error');
    } finally {
      setAvatarFetchingLb(false);
    }
  };

  const handleSaveTmdb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tmdbInput.trim()) return;
    setTmdbSaving(true);
    try {
      const res = await api.saveTmdbCredential(tmdbInput.trim());
      setTmdb(res.tmdb);
      setTmdbInput('');
      notify('TMDB credentials verified and stored securely on the backend.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid TMDB credential.', 'error');
    } finally {
      setTmdbSaving(false);
    }
  };

  const handleRemoveTmdb = async () => {
    try {
      const res = await api.removeTmdbCredential();
      setTmdb(res.tmdb);
      notify('Saved local TMDB credential removed.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove credential.', 'error');
    }
  };

  const handleClearReviews = async () => {
    if (!window.confirm('Clear all imported Letterboxd reviews from FRAME?')) return;
    try {
      await api.clearReviews();
      notify('Imported Letterboxd library cleared.', 'info');
      fetchSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to clear library.', 'error');
    }
  };

  const handleFetchLetterboxdUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lbUsernameInput.trim()) return;
    setLbFetching(true);
    try {
      const res = await api.fetchLetterboxdUser(lbUsernameInput.trim(), 'replace');
      notify(
        `Signed in as ${res.displayName} (@${res.username}) — synced ${res.stats.totalEntries} films.`,
        'success'
      );
      setLbUsernameInput('');
      await refreshUser();
      fetchSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to fetch Letterboxd account.', 'error');
    } finally {
      setLbFetching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-8 space-y-8 flex-1">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00e054]">
            Studio Configuration
          </p>
          <h1 className="font-['Playfair_Display'] text-3xl sm:text-4xl font-bold text-white mt-1">
            Settings & Services
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Customize your profile branding, default editor settings, and backend integrations.
          </p>
        </div>

        {loading || !settings ? (
          <div className="flex items-center justify-center py-20 gap-2 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-[#00e054]" />
            <span>Loading settings...</span>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Profile & Story Defaults */}
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-slate-800/90 bg-[#101622] overflow-hidden"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-800/80 px-6 py-4">
                <User className="w-4 h-4 text-[#00e054]" />
                <h2 className="text-base font-semibold text-white">Profile & Story Identity</h2>
              </div>

              <div className="p-6 space-y-6">
                {/* Avatar Row */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                  <ProfileAvatar
                    src={settings.avatarUrl}
                    name={settings.displayName || settings.username}
                    sizeClass="h-20 w-20"
                    textSizeClass="text-2xl"
                    className="border-2 border-slate-700"
                  />
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-white">Story Profile Picture</div>
                    <p className="text-xs text-slate-400">
                      Automatically placed inside Story cards alongside your handle. Falls back to your letter badge if unavailable.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleAvatarUpload}
                      />
                      <button
                        type="button"
                        disabled={avatarUploading}
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                      >
                        {avatarUploading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-[#00e054]" />
                        )}
                        Upload Photo
                      </button>
                      <button
                        type="button"
                        disabled={avatarFetchingLb || !settings.username}
                        onClick={handleFetchLbAvatar}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                      >
                        {avatarFetchingLb ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#40bcf4]" />
                        ) : (
                          <Search className="w-3.5 h-3.5 text-[#40bcf4]" />
                        )}
                        Auto-Fetch from Letterboxd
                      </button>
                      {settings.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setSettings({ ...settings, avatarUrl: null })}
                          className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-400 hover:text-rose-400"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Username & Display Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Letterboxd / Story Handle
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm">
                        @
                      </span>
                      <input
                        type="text"
                        value={settings.username}
                        onChange={(e) =>
                          setSettings({ ...settings, username: e.target.value.replace(/^@+/, '') })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-[#0b0f17] pl-8 pr-4 py-2.5 text-sm text-white focus:border-[#00e054] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={settings.displayName}
                      onChange={(e) => setSettings({ ...settings, displayName: e.target.value })}
                      className="w-full rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 py-2.5 text-sm text-white focus:border-[#00e054] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Editor Defaults */}
                <div className="pt-4 border-t border-slate-800/80 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Sliders className="w-3.5 h-3.5" /> Story Editor Defaults
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Default Star Color
                    </label>
                    <div className="flex items-center gap-2 pt-1">
                      {STAR_SWATCHES.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => setSettings({ ...settings, defaultStarColor: swatch })}
                          className={`h-7 w-7 rounded-full border-2 transition-transform ${
                            settings.defaultStarColor === swatch
                              ? 'border-white scale-110'
                              : 'border-transparent hover:scale-105'
                          }`}
                          style={{ backgroundColor: swatch }}
                          aria-label={`Select star color ${swatch}`}
                        />
                      ))}
                      <input
                        type="color"
                        value={settings.defaultStarColor}
                        onChange={(e) =>
                          setSettings({ ...settings, defaultStarColor: e.target.value })
                        }
                        className="h-7 w-8 rounded cursor-pointer bg-transparent border-0"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    {[
                      {
                        key: 'defaultShowBranding' as const,
                        label: 'Include Letterboxd branding badge on new templates',
                      },
                      {
                        key: 'snapToGuides' as const,
                        label: 'Enable magnetic alignment snap guides in the Story Editor',
                      },
                      {
                        key: 'showSafeZones' as const,
                        label: 'Show Instagram Story UI safe-zone margins by default',
                      },
                    ].map((opt) => (
                      <label
                        key={opt.key}
                        className="flex items-center gap-3 text-sm text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={settings[opt.key]}
                          onChange={(e) =>
                            setSettings({ ...settings, [opt.key]: e.target.checked })
                          }
                          className="h-4 w-4 rounded accent-[#00e054]"
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-800/80 bg-[#0c111b] px-6 py-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#00e054] px-5 py-2.5 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] disabled:opacity-40 transition-all"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Save Preferences
                </button>
              </div>
            </form>

            {/* Connected Services: TMDB */}
            <section className="rounded-2xl border border-slate-800/90 bg-[#101622] overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-4 h-4 text-[#40bcf4]" />
                  <h2 className="text-base font-semibold text-white">
                    The Movie Database (TMDB) API
                  </h2>
                </div>
                {tmdb?.configured ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00e054]/15 border border-[#00e054]/30 px-3 py-1 text-xs font-medium text-[#00e054]">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Connected ({tmdb.maskedHint})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-medium text-amber-300">
                    <AlertCircle className="w-3.5 h-3.5" /> Not Configured
                  </span>
                )}
              </div>

              <div className="p-6 space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#0b0f17]/80 p-3.5 text-xs text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-[#00e054] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-medium text-white">Backend-Only Credential Storage</p>
                    <p className="text-slate-400 leading-relaxed">
                      TMDB API keys are stored strictly on the Express backend (<code className="font-mono text-slate-200">.env</code> or{' '}
                      <code className="font-mono text-slate-200">.env.local</code>) and are never exposed in frontend code or API responses. Get a free key at{' '}
                      <a
                        href="https://www.themoviedb.org/settings/api"
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#40bcf4] hover:underline inline-flex items-center gap-0.5"
                      >
                        themoviedb.org/settings/api <ExternalLink className="w-3 h-3" />
                      </a>
                      .
                    </p>
                  </div>
                </div>

                {tmdb?.locked ? (
                  <div className="rounded-xl border border-[#00e054]/25 bg-[#00e054]/8 p-3.5 text-xs text-emerald-100">
                    TMDB is pre-configured on this server for all visitors — posters, backdrops, cast, and movie details work automatically with no API key required.
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleSaveTmdb} className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="password"
                        value={tmdbInput}
                        onChange={(e) => setTmdbInput(e.target.value)}
                        placeholder="Paste TMDB Read Access Token (v4) or API Key (v3)..."
                        className="flex-1 rounded-xl border border-slate-700 bg-[#0b0f17] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={tmdbSaving || !tmdbInput.trim()}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#40bcf4] px-5 py-2.5 text-sm font-semibold text-[#04111a] hover:bg-[#62cbf8] disabled:opacity-40 transition-all"
                      >
                        {tmdbSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                        Verify & Save
                      </button>
                    </form>

                    {tmdb?.configured && tmdb.source === 'env_local' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleRemoveTmdb}
                          className="inline-flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove saved credential
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>

            {/* Connected Services: Letterboxd Data Import */}
            <section className="rounded-2xl border border-slate-800/90 bg-[#101622] overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex -space-x-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ff8000]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#00e054]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#40bcf4]" />
                  </span>
                  <h2 className="text-base font-semibold text-white">Letterboxd Account & Import</h2>
                </div>
                <span className="rounded-full bg-[#00e054]/15 border border-[#00e054]/30 px-3 py-1 text-xs font-mono text-[#00e054]">
                  Public RSS + ZIP/CSV
                </span>
              </div>

              <div className="p-6 space-y-4">
                <p className="text-sm text-slate-400 leading-relaxed">
                  Enter any public Letterboxd <strong className="text-slate-200">@username</strong> below to pull your recent public reviews, ratings, and posters directly via Letterboxd&apos;s official RSS feed (up to ~50 recent entries), or upload a full <code className="font-mono text-slate-200">.zip</code> / <code className="font-mono text-slate-200">.csv</code> export for your entire all-time film archive.
                </p>

                <form onSubmit={handleFetchLetterboxdUser} className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <AtSign className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={lbUsernameInput}
                      onChange={(e) => setLbUsernameInput(e.target.value)}
                      placeholder="Enter Letterboxd username (e.g. username or profile URL)..."
                      className="w-full rounded-xl border border-slate-700 bg-[#0b0f17] pl-9 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={lbFetching || !lbUsernameInput.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-5 py-2.5 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] disabled:opacity-40 transition-all"
                  >
                    {lbFetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    {lbFetching ? 'Fetching...' : 'Fetch Account'}
                  </button>
                </form>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-3">
                    <div className="text-xl font-bold font-mono text-white">{stats.reviewsCount}</div>
                    <div className="text-xs text-slate-400">Logged Films</div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-3">
                    <div className="text-xl font-bold font-mono text-[#00e054]">
                      {stats.writtenReviewsCount}
                    </div>
                    <div className="text-xs text-slate-400">Written Reviews</div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-3">
                    <div className="text-xl font-bold font-mono text-[#40bcf4]">
                      {stats.designsCount}
                    </div>
                    <div className="text-xs text-slate-400">Saved Stories</div>
                  </div>
                </div>

                {settings.lastLetterboxdImportAt && (
                  <p className="text-xs text-slate-400">
                    Last import:{' '}
                    <span className="text-slate-200">
                      {new Date(settings.lastLetterboxdImportAt).toLocaleString()}
                    </span>
                    {settings.lastLetterboxdImportFiles.length > 0 && (
                      <>
                        {' '}
                        ({settings.lastLetterboxdImportFiles.join(', ')})
                      </>
                    )}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#00e054]/15 border border-[#00e054]/35 px-4 py-2 text-sm font-medium text-[#00e054] hover:bg-[#00e054] hover:text-[#06110a] transition-all"
                  >
                    <Upload className="w-4 h-4" />
                    Import Letterboxd Export
                  </button>

                  {stats.reviewsCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearReviews}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear Imported Library
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      <LetterboxdImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={fetchSettings}
      />
    </div>
  );
}
