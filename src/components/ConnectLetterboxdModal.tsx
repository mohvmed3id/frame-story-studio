import React, { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AtSign, X, Loader2, Upload, AlertCircle, ArrowRight, Link2 } from 'lucide-react';
import { api } from '../lib/api';
import { useUser } from '../context/UserContext';
import { useToast } from './Toast';
import { ProfileAvatar } from './ProfileAvatar';
import { BookmarkletSetup } from './BookmarkletSetup';

export function ConnectLetterboxdModal() {
  const { connectModalOpen, closeConnectModal, refreshUser, settings } = useUser();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState(
    settings?.letterboxdConnected ? settings.username : ''
  );
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [uploadedAvatarUrl, setUploadedAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!connectModalOpen) return null;

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setError(null);
    try {
      const uploaded = await api.uploadImage(file);
      setUploadedAvatarUrl(uploaded.url);
      setAvatarUrlInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const chosenAvatar = uploadedAvatarUrl || avatarUrlInput.trim() || undefined;
      const res = await api.fetchLetterboxdUser(username.trim(), 'replace', chosenAvatar);
      await refreshUser();
      notify(
        `Signed in as ${res.displayName} (@${res.username}) — loaded ${res.stats.totalEntries} films!`,
        'success'
      );
      closeConnectModal();
      if (location.pathname === '/') {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect Letterboxd account.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewAvatar = uploadedAvatarUrl || (avatarUrlInput.startsWith('http') ? avatarUrlInput : null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeConnectModal();
      }}
    >
      <div className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl border border-slate-800 bg-[#101622] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="flex -space-x-1">
              <span className="h-3 w-3 rounded-full bg-[#ff8000]" />
              <span className="h-3 w-3 rounded-full bg-[#00e054]" />
              <span className="h-3 w-3 rounded-full bg-[#40bcf4]" />
            </span>
            <h2 className="text-base font-semibold text-white">Continue with Letterboxd</h2>
          </div>
          <button
            type="button"
            onClick={closeConnectModal}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConnect} className="p-6 space-y-5 overflow-y-auto">
          <p className="text-xs text-slate-400 leading-relaxed">
            No passwords or signup needed. Enter your public Letterboxd username to sign in—FRAME
            will use your name, profile photo, and film diary across the studio.
          </p>

          {/* Username input */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Letterboxd Username or Profile Link
            </label>
            <div className="relative">
              <AtSign className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                autoFocus
                required
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username or letterboxd.com/username"
                className="w-full rounded-xl border border-slate-700 bg-[#0b0f17] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
              />
            </div>
          </div>

          {/* Optional Profile Picture */}
          <div className="rounded-xl border border-slate-800 bg-[#0b0f17]/70 p-3.5 space-y-3">
            <div className="flex items-center gap-3">
              <ProfileAvatar
                src={previewAvatar}
                name={username || 'F'}
                sizeClass="h-12 w-12"
                textSizeClass="text-lg"
                className="border border-slate-700"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-white">Profile Picture (Optional)</div>
                <p className="text-[11px] text-slate-400">
                  Shown in the header & on top of every Story poster
                </p>
              </div>
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleAvatarFile}
              />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 shrink-0"
              >
                {uploadingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#00e054]" />
                )}
                Upload
              </button>
            </div>

            <div className="relative">
              <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={avatarUrlInput}
                onChange={(e) => {
                  setAvatarUrlInput(e.target.value);
                  setUploadedAvatarUrl(null);
                }}
                placeholder="Or paste your Letterboxd avatar image URL (a.ltrbxd.com/...)"
                className="w-full rounded-lg border border-slate-800 bg-[#101622] pl-8 pr-3 py-1.5 text-[11px] text-slate-200 placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
              />
            </div>
          </div>

          <BookmarkletSetup />

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !username.trim()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-5 py-3 text-sm font-semibold text-[#051209] hover:bg-[#1ef26d] disabled:opacity-40 shadow-lg shadow-[#00e054]/20 transition-all"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Connecting Account...
              </>
            ) : (
              <>
                Continue with Letterboxd
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
