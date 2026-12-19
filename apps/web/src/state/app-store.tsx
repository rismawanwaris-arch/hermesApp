import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import type {
  CreateJobdeskInput,
  CreateReminderInput,
  CronJob,
  CronRun,
  HealthStatus,
  Jobdesk,
  OfflineMutation,
  Reminder,
  TodaySummary,
} from '@hermes-hub/shared';
import { ApiClient, ApiError } from '../lib/api-client.js';
import { reconcileReminderNotifications } from '../lib/notifications.js';
import { OfflineOutbox } from '../lib/offline-outbox.js';
import {
  loadConnectionConfig,
  saveConnectionConfig,
  storageAdapter,
  STORAGE_KEYS,
  type ConnectionConfig,
} from '../lib/storage.js';

export type ConnectionStatus = 'online' | 'syncing' | 'offline';
export type ThemeMode = 'system' | 'light' | 'dark';

interface AppStoreValue {
  connection: ConnectionConfig;
  needsOnboarding: boolean;
  connectionStatus: ConnectionStatus;
  theme: ThemeMode;
  timeZone: string;
  today: TodaySummary | null;
  crons: CronJob[];
  runs: CronRun[];
  jobdesks: Jobdesk[];
  reminders: Reminder[];
  pendingMutations: OfflineMutation[];
  lastToast: { id: string; text: string } | null;
  dismissToast: () => void;
  setTheme: (mode: ThemeMode) => Promise<void>;
  setTimeZone: (tz: string) => Promise<void>;
  updateConnection: (cfg: ConnectionConfig) => Promise<void>;
  refreshAll: () => Promise<void>;
  runHealthCheck: () => Promise<HealthStatus>;
  createJobdesk: (input: CreateJobdeskInput) => Promise<void>;
  toggleJobdesk: (id: string) => Promise<void>;
  deleteJobdesk: (id: string) => Promise<void>;
  createReminder: (input: CreateReminderInput) => Promise<void>;
  snoozeReminder: (id: string, minutesOrTomorrow: number | 'tomorrow') => Promise<void>;
  completeReminder: (id: string) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;
  markCronRun: (runId: string, patch: { isRead?: boolean; isPinned?: boolean }) => Promise<void>;
  triggerCron: (
    jobId: string,
  ) => Promise<{ supported: true; message: string } | { supported: false; reason: string; fallbackPrompt: string }>;
  flushOutbox: () => Promise<void>;
  apiClient: ApiClient;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [connection, setConnection] = useState<ConnectionConfig>({
    serverUrl: Capacitor.isNativePlatform() ? '' : typeof window !== 'undefined' ? window.location.origin : '',
    accessToken: '',
  });
  const [loadedConfig, setLoadedConfig] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('syncing');
  const [theme, setThemeState] = useState<ThemeMode>('system');
  const [timeZone, setTimeZoneState] = useState('Asia/Jakarta');

  const [today, setToday] = useState<TodaySummary | null>(null);
  const [crons, setCrons] = useState<CronJob[]>([]);
  const [runs, setRuns] = useState<CronRun[]>([]);
  const [jobdesks, setJobdesks] = useState<Jobdesk[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [pendingMutations, setPendingMutations] = useState<OfflineMutation[]>([]);
  const [lastToast, setLastToast] = useState<{ id: string; text: string } | null>(null);

  const connRef = useRef(connection);
  connRef.current = connection;

  const outboxRef = useRef(new OfflineOutbox(storageAdapter));
  const apiClient = useMemo(() => new ApiClient(() => connRef.current), []);

  const showToast = useCallback((text: string) => {
    setLastToast({ id: `${Date.now()}`, text });
  }, []);

  const dismissToast = useCallback(() => setLastToast(null), []);

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
    };
    apply();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', apply);
    return () => mq?.removeEventListener?.('change', apply);
  }, [theme]);

  // Hydrate initial config + cached snapshots
  useEffect(() => {
    let active = true;
    (async () => {
      const [cfg, savedTheme, savedTz, cToday, cCrons, cRuns, cJobdesks, cReminders, pending] =
        await Promise.all([
          loadConnectionConfig(),
          storageAdapter.get(STORAGE_KEYS.THEME),
          storageAdapter.get(STORAGE_KEYS.TIMEZONE),
          storageAdapter.get(STORAGE_KEYS.CACHE_TODAY),
          storageAdapter.get(STORAGE_KEYS.CACHE_CRONS),
          storageAdapter.get(STORAGE_KEYS.CACHE_RUNS),
          storageAdapter.get(STORAGE_KEYS.CACHE_JOBDESKS),
          storageAdapter.get(STORAGE_KEYS.CACHE_REMINDERS),
          outboxRef.current.listPending(),
        ]);

      if (!active) return;
      setConnection(cfg);
      connRef.current = cfg;
      if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') {
        setThemeState(savedTheme);
      }
      if (savedTz) setTimeZoneState(savedTz);
      if (cToday) setToday(JSON.parse(cToday));
      if (cCrons) setCrons(JSON.parse(cCrons));
      if (cRuns) setRuns(JSON.parse(cRuns));
      if (cJobdesks) setJobdesks(JSON.parse(cJobdesks));
      if (cReminders) setReminders(JSON.parse(cReminders));
      setPendingMutations(pending);
      setLoadedConfig(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const refreshAll = useCallback(async () => {
    if (!connRef.current.serverUrl || !connRef.current.accessToken) {
      setConnectionStatus('offline');
      return;
    }
    setConnectionStatus('syncing');
    try {
      const [t, c, r, j, rem] = await Promise.all([
        apiClient.today(),
        apiClient.listCrons(),
        apiClient.listCronRuns(),
        apiClient.listJobdesks('today'),
        apiClient.listReminders(),
      ]);
      setToday(t);
      setCrons(c);
      setRuns(r);
      setJobdesks(j);
      setReminders(rem);
      setConnectionStatus('online');

      void Promise.all([
        storageAdapter.set(STORAGE_KEYS.CACHE_TODAY, JSON.stringify(t)),
        storageAdapter.set(STORAGE_KEYS.CACHE_CRONS, JSON.stringify(c)),
        storageAdapter.set(STORAGE_KEYS.CACHE_RUNS, JSON.stringify(r)),
        storageAdapter.set(STORAGE_KEYS.CACHE_JOBDESKS, JSON.stringify(j)),
        storageAdapter.set(STORAGE_KEYS.CACHE_REMINDERS, JSON.stringify(rem)),
        reconcileReminderNotifications(rem),
      ]);
    } catch {
      setConnectionStatus('offline');
    }
  }, [apiClient]);

  const flushOutbox = useCallback(async () => {
    const res = await outboxRef.current.flush({
      toggleJobdesk: (id, key) => apiClient.toggleJobdesk(id, key),
      snoozeReminder: (id, untilIso, key) => apiClient.snoozeReminder(id, untilIso, key),
      completeReminder: (id, key) => apiClient.completeReminder(id, key),
    });
    const remaining = await outboxRef.current.listPending();
    setPendingMutations(remaining);
    if (res.flushed > 0) {
      showToast(`${res.flushed} aksi offline berhasil disinkronkan`);
      await refreshAll();
    }
  }, [apiClient, refreshAll, showToast]);

  // Initial fetch + SSE live events + network/app resume listeners
  useEffect(() => {
    if (!loadedConfig || !connection.serverUrl || !connection.accessToken) return;

    void flushOutbox().then(() => refreshAll());

    const ac = new AbortController();
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connectSse = async () => {
      while (!ac.signal.aborted) {
        try {
          await apiClient.subscribeEvents((ev) => {
            if (ev.type === 'mcp_mutation') {
              showToast(ev.summary);
            }
            void refreshAll();
          }, ac.signal);
        } catch {
          if (ac.signal.aborted) break;
          await new Promise<void>((resolve) => {
            reconnectTimer = setTimeout(resolve, 4000);
          });
        }
      }
    };
    void connectSse();

    const onOnline = () => {
      void flushOutbox().then(() => refreshAll());
    };
    window.addEventListener('online', onOnline);

    let netRemove: (() => void) | null = null;
    let appRemove: (() => void) | null = null;

    if (Capacitor.isNativePlatform()) {
      void Network.addListener('networkStatusChange', (status) => {
        if (status.connected) onOnline();
      }).then((h) => {
        netRemove = () => void h.remove();
      });
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) onOnline();
      }).then((h) => {
        appRemove = () => void h.remove();
      });
    }

    return () => {
      ac.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener('online', onOnline);
      netRemove?.();
      appRemove?.();
    };
  }, [loadedConfig, connection.serverUrl, connection.accessToken, apiClient, flushOutbox, refreshAll, showToast]);

  const setTheme = useCallback(async (mode: ThemeMode) => {
    setThemeState(mode);
    await storageAdapter.set(STORAGE_KEYS.THEME, mode);
  }, []);

  const setTimeZone = useCallback(async (tz: string) => {
    setTimeZoneState(tz);
    await storageAdapter.set(STORAGE_KEYS.TIMEZONE, tz);
  }, []);

  const updateConnection = useCallback(
    async (cfg: ConnectionConfig) => {
      const normalized = {
        serverUrl: cfg.serverUrl.trim().replace(/\/+$/, ''),
        accessToken: cfg.accessToken.trim(),
      };
      await saveConnectionConfig(normalized);
      connRef.current = normalized;
      setConnection(normalized);
    },
    [],
  );

  const runHealthCheck = useCallback(async () => {
    return apiClient.health();
  }, [apiClient]);

  const createJobdesk = useCallback(
    async (input: CreateJobdeskInput) => {
      await apiClient.createJobdesk(input);
      await refreshAll();
    },
    [apiClient, refreshAll],
  );

  const toggleJobdesk = useCallback(
    async (id: string) => {
      // Optimistic update
      setJobdesks((prev) =>
        prev.map((j) =>
          j.id === id
            ? {
                ...j,
                doneToday: !j.doneToday,
                status: j.isRecurringDaily ? j.status : j.status === 'done' ? 'active' : 'done',
              }
            : j,
        ),
      );
      try {
        await apiClient.toggleJobdesk(id);
        await refreshAll();
      } catch (err) {
        if (!(err instanceof ApiError)) {
          await outboxRef.current.enqueue({ kind: 'toggle_jobdesk', targetId: id, payload: {} });
          setPendingMutations(await outboxRef.current.listPending());
          showToast('Offline: perubahan jobdesk disimpan ke antrean');
        } else {
          await refreshAll();
        }
      }
    },
    [apiClient, refreshAll, showToast],
  );

  const deleteJobdesk = useCallback(
    async (id: string) => {
      await apiClient.deleteJobdesk(id);
      await refreshAll();
    },
    [apiClient, refreshAll],
  );

  const createReminder = useCallback(
    async (input: CreateReminderInput) => {
      await apiClient.createReminder(input);
      await refreshAll();
    },
    [apiClient, refreshAll],
  );

  const snoozeReminder = useCallback(
    async (id: string, minutesOrTomorrow: number | 'tomorrow') => {
      let targetDate: Date;
      if (minutesOrTomorrow === 'tomorrow') {
        targetDate = new Date();
        targetDate.setDate(targetDate.getDate() + 1);
        targetDate.setHours(8, 0, 0, 0);
      } else {
        targetDate = new Date(Date.now() + minutesOrTomorrow * 60_000);
      }
      const untilIso = targetDate.toISOString();

      setReminders((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: 'snoozed', snoozedUntil: untilIso } : r)),
      );

      try {
        await apiClient.snoozeReminder(id, untilIso);
        await refreshAll();
      } catch (err) {
        if (!(err instanceof ApiError)) {
          await outboxRef.current.enqueue({
            kind: 'snooze_reminder',
            targetId: id,
            payload: { untilIso },
          });
          setPendingMutations(await outboxRef.current.listPending());
          showToast('Offline: tunda pengingat disimpan ke antrean');
        } else {
          await refreshAll();
        }
      }
    },
    [apiClient, refreshAll, showToast],
  );

  const completeReminder = useCallback(
    async (id: string) => {
      try {
        await apiClient.completeReminder(id);
        await refreshAll();
      } catch (err) {
        if (!(err instanceof ApiError)) {
          await outboxRef.current.enqueue({ kind: 'complete_reminder', targetId: id, payload: {} });
          setPendingMutations(await outboxRef.current.listPending());
          showToast('Offline: penyelesaian pengingat disimpan ke antrean');
        }
      }
    },
    [apiClient, refreshAll, showToast],
  );

  const deleteReminder = useCallback(
    async (id: string) => {
      await apiClient.deleteReminder(id);
      await refreshAll();
    },
    [apiClient, refreshAll],
  );

  const markCronRun = useCallback(
    async (runId: string, patch: { isRead?: boolean; isPinned?: boolean }) => {
      const updated = await apiClient.markCronRun(runId, patch);
      setRuns((prev) => prev.map((r) => (r.runId === runId ? updated : r)));
    },
    [apiClient],
  );

  const triggerCron = useCallback(
    async (jobId: string) => {
      return apiClient.triggerCron(jobId);
    },
    [apiClient],
  );

  const needsOnboarding = loadedConfig && (!connection.serverUrl || !connection.accessToken);

  return (
    <AppStoreContext.Provider
      value={{
        connection,
        needsOnboarding,
        connectionStatus,
        theme,
        timeZone,
        today,
        crons,
        runs,
        jobdesks,
        reminders,
        pendingMutations,
        lastToast,
        dismissToast,
        setTheme,
        setTimeZone,
        updateConnection,
        refreshAll,
        runHealthCheck,
        createJobdesk,
        toggleJobdesk,
        deleteJobdesk,
        createReminder,
        snoozeReminder,
        completeReminder,
        deleteReminder,
        markCronRun,
        triggerCron,
        flushOutbox,
        apiClient,
      }}
    >
      {children}
    </AppStoreContext.Provider>
  );
}

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppStoreProvider');
  return ctx;
}
