import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  Settings,
  Film,
  UserRound,
  Menu,
  X,
  RefreshCw,
  LogOut,
  Camera,
  ExternalLink,
  ChevronDown,
  UserPlus,
} from 'lucide-react';
import { useUser } from '../context/UserContext';
import { ProfileAvatar } from './ProfileAvatar';

export function FrameLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#141e2e] to-[#0b0f17] border border-slate-700/70 shadow-lg group-hover:border-[#00e054]/60 transition-colors">
        <div className="flex items-center -space-x-1">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff8000] opacity-95" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#00e054] opacity-95 ring-1 ring-[#0b0f17]/40" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#40bcf4] opacity-95 ring-1 ring-[#0b0f17]/40" />
        </div>
      </div>
      {!compact && (
        <div className="flex flex-col">
          <span className="font-['Syne'] text-lg font-extrabold tracking-[0.18em] text-white leading-none">
            FRAME
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-slate-400 mt-0.5">
            Story Studio
          </span>
        </div>
      )}
    </Link>
  );
}

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const openConnect = () => navigate('/connect');
  const {
    settings,
    syncing,
    syncConnectedAccount,
    disconnectAccount,
    uploadProfileAvatar,
  } = useUser();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/profile', label: 'Profile', icon: UserRound },
    { to: '/library', label: 'Library', icon: Film },
    { to: '/editor', label: 'Story Editor', icon: Sparkles },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const isActive = (to: string) =>
    location.pathname === to || (to !== '/' && location.pathname.startsWith(to));

  const connected = Boolean(settings?.letterboxdConnected);
  const displayName = settings?.displayName || settings?.username || 'Cinephile';
  const handle = settings?.username || 'cinephile';
  const initial = (displayName[0] || handle[0] || 'F').toUpperCase();

  const handleQuickPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadProfileAvatar(file);
    }
    e.target.value = '';
    setMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0b0f17]/85 backdrop-blur-xl">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleQuickPhotoUpload}
      />

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <FrameLogo />

        <nav className="hidden lg:flex items-center gap-1.5">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all ${
                  active
                    ? 'bg-[#00e054]/12 text-[#00e054] border border-[#00e054]/30'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Connected Letterboxd Profile Pill OR Connect Letterboxd CTA */}
        <div className="hidden lg:flex items-center gap-3">
          {connected ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2.5 rounded-full border border-slate-700/80 bg-[#121926] pl-1.5 pr-3 py-1.5 hover:border-[#00e054]/50 transition-all"
              >
                <ProfileAvatar
                  src={settings?.avatarUrl}
                  name={displayName}
                  sizeClass="h-7 w-7"
                  textSizeClass="text-xs"
                  className="ring-1 ring-white/15"
                />
                <div className="text-left leading-tight">
                  <div className="text-xs font-semibold text-white max-w-[120px] truncate">
                    {displayName}
                  </div>
                  <div className="text-[10px] font-mono text-[#00e054] max-w-[120px] truncate">
                    @{handle}
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-800 bg-[#101622] shadow-2xl py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-slate-800/80">
                    <div className="text-xs font-semibold text-white truncate">{displayName}</div>
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-[11px] font-mono text-[#00e054]">@{handle}</span>
                      {settings?.letterboxdProfileUrl && (
                        <a
                          href={settings.letterboxdProfileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-white"
                        >
                          Profile <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="p-1.5 space-y-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-slate-200 hover:bg-slate-800/80 transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#40bcf4]" />
                      {settings?.avatarUrl ? 'Change Profile Photo' : 'Set Profile Photo'}
                    </button>

                    <button
                      type="button"
                      disabled={syncing}
                      onClick={async () => {
                        await syncConnectedAccount();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-slate-200 hover:bg-slate-800/80 transition-colors"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-[#00e054] ${syncing ? 'animate-spin' : ''}`}
                      />
                      {syncing ? 'Syncing Reviews...' : 'Sync Latest Reviews'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        openConnect();
                      }}
                      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-slate-200 hover:bg-slate-800/80 transition-colors"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-slate-400" />
                      Switch Letterboxd Account
                    </button>

                    <div className="my-1 border-t border-slate-800/80" />

                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        await disconnectAccount();
                      }}
                      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={openConnect}
              className="inline-flex items-center gap-2.5 rounded-xl bg-[#00e054] px-4 py-2 text-sm font-semibold text-[#06110a] shadow-lg shadow-[#00e054]/20 hover:bg-[#19f069] transition-all"
            >
              <span className="flex -space-x-0.5">
                <span className="h-2 w-2 rounded-full bg-[#ff8000] ring-1 ring-[#06110a]/30" />
                <span className="h-2 w-2 rounded-full bg-[#06110a]" />
                <span className="h-2 w-2 rounded-full bg-[#40bcf4] ring-1 ring-[#06110a]/30" />
              </span>
              Connect Letterboxd
            </button>
          )}
        </div>

        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="lg:hidden inline-flex items-center justify-center rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-800/80 bg-[#0d131f] px-4 py-3 space-y-2">
          {connected ? (
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#101622] px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ProfileAvatar
                  src={settings?.avatarUrl}
                  name={displayName}
                  sizeClass="h-8 w-8"
                  textSizeClass="text-xs"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{displayName}</div>
                  <div className="text-[11px] font-mono text-[#00e054]">@{handle}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setMobileOpen(false);
                  await disconnectAccount();
                }}
                className="text-xs text-rose-400 hover:text-rose-300"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openConnect();
              }}
              className="w-full rounded-xl bg-[#00e054] py-2.5 text-sm font-semibold text-[#06110a]"
            >
              Connect Letterboxd
            </button>
          )}

          {navItems.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium ${
                isActive(to)
                  ? 'bg-[#00e054]/15 text-[#00e054]'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
