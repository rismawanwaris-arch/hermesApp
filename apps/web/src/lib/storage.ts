import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

export interface StorageAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export const STORAGE_KEYS = {
  SERVER_URL: 'hermes_server_url',
  ACCESS_TOKEN: 'hermes_access_token',
  THEME: 'hermes_theme',
  TIMEZONE: 'hermes_timezone',
  OFFLINE_OUTBOX: 'hermes_offline_outbox',
  CACHE_TODAY: 'hermes_cache_today',
  CACHE_CRONS: 'hermes_cache_crons',
  CACHE_RUNS: 'hermes_cache_runs',
  CACHE_JOBDESKS: 'hermes_cache_jobdesks',
  CACHE_REMINDERS: 'hermes_cache_reminders',
} as const;

export const storageAdapter: StorageAdapter = {
  async get(key: string): Promise<string | null> {
    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key });
      return value ?? null;
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async set(key: string, value: string): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({ key, value });
      return;
    }
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // ignore quota errors
    }
  },
  async remove(key: string): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await Preferences.remove({ key });
      return;
    }
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};

export interface ConnectionConfig {
  serverUrl: string;
  accessToken: string;
}

export async function loadConnectionConfig(): Promise<ConnectionConfig> {
  const [savedUrl, savedToken] = await Promise.all([
    storageAdapter.get(STORAGE_KEYS.SERVER_URL),
    storageAdapter.get(STORAGE_KEYS.ACCESS_TOKEN),
  ]);

  const defaultUrl = Capacitor.isNativePlatform()
    ? ''
    : typeof window !== 'undefined'
      ? window.location.origin
      : 'http://localhost:3000';

  return {
    serverUrl: (savedUrl ?? defaultUrl).replace(/\/+$/, ''),
    accessToken: savedToken ?? '',
  };
}

export async function saveConnectionConfig(cfg: ConnectionConfig): Promise<void> {
  await Promise.all([
    storageAdapter.set(STORAGE_KEYS.SERVER_URL, cfg.serverUrl.trim().replace(/\/+$/, '')),
    storageAdapter.set(STORAGE_KEYS.ACCESS_TOKEN, cfg.accessToken.trim()),
  ]);
}
