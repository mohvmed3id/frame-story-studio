import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import { useUser } from '../context/UserContext';
import { useToast } from '../components/Toast';
import { ProfileAvatar } from '../components/ProfileAvatar';

/** Landing page for the "Send to FRAME" bookmark. Nothing is saved until the user confirms. */
export function ConnectPage() {
  const params = new URLSearchParams(useLocation().hash.slice(1));
  const username = params.get('u') || '';
  const name = params.get('n') || username;
  const avatar = params.get('a') || '';

  const { refreshUser } = useUser();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.fetchLetterboxdUser(username, 'replace', avatar || undefined);
      await refreshUser();
      notify(`Signed in as @${res.username}.`, 'success');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect Letterboxd account.');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#0b0f17] p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-[#101622] p-6 text-center space-y-4">
        {username ? (
          <>
            <ProfileAvatar
              src={avatar || null}
              name={name}
              sizeClass="h-24 w-24 mx-auto"
              textSizeClass="text-3xl"
              className="border-2 border-slate-700"
            />
            <div>
              <h1 className="text-lg font-semibold text-white">{name}</h1>
              <p className="text-sm text-slate-400">@{username}</p>
            </div>
            {!avatar && <p className="text-xs text-slate-400">No profile picture was found on that page.</p>}
            {error && <p className="text-xs text-rose-300">{error}</p>}
            <button
              type="button"
              onClick={connect}
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-5 py-3 text-sm font-semibold text-[#051209] disabled:opacity-40"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              This is me
            </button>
          </>
        ) : (
          <p className="text-sm text-slate-400">Use the Send to FRAME bookmark on your Letterboxd profile.</p>
        )}
        <Link to="/" className="block text-xs text-slate-500 hover:text-white">
          Cancel
        </Link>
      </div>
    </div>
  );
}
