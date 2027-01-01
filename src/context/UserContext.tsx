import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import type { TmdbStatus, UserSettings } from '../types';

interface UserContextValue {
  settings: UserSettings | null;
  tmdb: TmdbStatus | null;
  stats: { reviewsCount: number; writtenReviewsCount: number; designsCount: number };
  loading: boolean;
  syncing: boolean;
  connectModalOpen: boolean;
  openConnectModal: () => void;
  closeConnectModal: () => void;
  refreshUser: () => Promise<void>;
  syncConnectedAccount: () => Promise<void>;
  disconnectAccount: () => Promise<void>;
  uploadProfileAvatar: (file: File) => Promise<void>;
}

const UserContext = createContext<UserContextValue>({
  settings: null,
  tmdb: null,
  stats: { reviewsCount: 0, writtenReviewsCount: 0, designsCount: 0 },
  loading: true,
  syncing: false,
  connectModalOpen: false,
  openConnectModal: () => {},
  closeConnectModal: () => {},
  refreshUser: async () => {},
  syncConnectedAccount: async () => {},
  disconnectAccount: async () => {},
  uploadProfileAvatar: async () => {},
});

export function useUser() {
  return useContext(UserContext);
}

export function UserProvider({ children }: { children: React.ReactNode }) {
  const { notify } = useToast();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [tmdb, setTmdb] = useState<TmdbStatus | null>(null);
  const [stats, setStats] = useState({ reviewsCount: 0, writtenReviewsCount: 0, designsCount: 0 });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [connectModalOpen, setConnectModalOpen] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.getSettings();
      setSettings(data.settings);
      setTmdb(data.tmdb);
      setStats(data.stats);
    } catch {
      // ignore transient startup errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const syncConnectedAccount = useCallback(async () => {
    if (!settings?.letterboxdConnected || !settings.username) return;
    setSyncing(true);
    try {
      const res = await api.fetchLetterboxdUser(settings.username, 'merge');
      setSettings(res.settings);
      await refreshUser();
      notify(`Synced latest activity for @${res.username}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sync failed.', 'error');
    } finally {
      setSyncing(false);
    }
  }, [settings, refreshUser, notify]);

  const disconnectAccount = useCallback(async () => {
    try {
      const res = await api.disconnectLetterboxd(true);
      setSettings(res.settings);
      await refreshUser();
      notify('Signed out of Letterboxd account.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not disconnect.', 'error');
    }
  }, [refreshUser, notify]);

  const uploadProfileAvatar = useCallback(
    async (file: File) => {
      try {
        const uploaded = await api.uploadImage(file);
        const res = await api.updateSettings({ avatarUrl: uploaded.url });
        setSettings(res.settings);
        notify('Profile picture updated across FRAME.', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to upload profile picture.', 'error');
      }
    },
    [notify]
  );

  return (
    <UserContext.Provider
      value={{
        settings,
        tmdb,
        stats,
        loading,
        syncing,
        connectModalOpen,
        openConnectModal: () => setConnectModalOpen(true),
        closeConnectModal: () => setConnectModalOpen(false),
        refreshUser,
        syncConnectedAccount,
        disconnectAccount,
        uploadProfileAvatar,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}
