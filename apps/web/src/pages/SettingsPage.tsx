import React, { useState } from 'react';
import { CheckCircle2, RefreshCw, Server, ShieldCheck, WifiOff, XCircle } from 'lucide-react';
import type { HealthStatus } from '@hermes-hub/shared';
import { useAppStore, type ThemeMode } from '../state/app-store.js';

export function SettingsPage({ isOnboarding = false }: { isOnboarding?: boolean }) {
  const {
    connection,
    theme,
    timeZone,
    pendingMutations,
    setTheme,
    setTimeZone,
    updateConnection,
    runHealthCheck,
    refreshAll,
    flushOutbox,
  } = useAppStore();

  const [serverUrl, setServerUrl] = useState(connection.serverUrl);
  const [accessToken, setAccessToken] = useState(connection.accessToken);
  const [testing, setTesting] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await updateConnection({ serverUrl, accessToken });
    setSavedMsg('Konfigurasi koneksi disimpan.');
    await refreshAll();
  };

  const handleTest = async () => {
    setTesting(true);
    setTestError(null);
    setHealth(null);
    try {
      await updateConnection({ serverUrl, accessToken });
      const res = await runHealthCheck();
      setHealth(res);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Gagal terhubung ke server');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          {isOnboarding ? 'Hubungkan ke Hermes Hub' : 'Pengaturan & Diagnostik'}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Masukkan URL Tailscale HTTPS ZimaOS dan Access Token pribadi Anda.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Server URL
          </label>
          <input
            type="url"
            required
            placeholder="https://hermes-hub.tailnet.ts.net"
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            APP_ACCESS_TOKEN
          </label>
          <input
            type="password"
            required
            placeholder="Tempel token akses Anda"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Simpan & Hubungkan
          </button>
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} />
            Tes Koneksi
          </button>
        </div>

        {savedMsg && <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{savedMsg}</p>}
        {testError && (
          <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>{testError}</span>
          </div>
        )}

        {health && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950">
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              Diagnostik 5 Lapis ({health.mode.toUpperCase()} • {health.timeZone})
            </div>
            <DiagRow ok={true} label="1. Hub Reachable (Tailscale / HTTP)" detail="OK" />
            <DiagRow ok={true} label="2. APP_ACCESS_TOKEN Valid" detail="Terotentikasi" />
            <DiagRow
              ok={health.hermesApi.reachable}
              label="3. Hermes API (hermes-agent)"
              detail={
                health.hermesApi.reachable
                  ? `${health.hermesApi.latencyMs ?? 0} ms`
                  : health.hermesApi.error || 'Tidak terjangkau'
              }
            />
            <DiagRow
              ok={health.hermesVolume.readable}
              label="4. Volume Hermes (:ro)"
              detail={
                health.hermesVolume.readable
                  ? `${health.hermesVolume.jobsCount} cron terbaca`
                  : health.hermesVolume.error || 'Gagal baca'
              }
            />
            <DiagRow
              ok={Boolean(health.mcp.lastCallAt)}
              label="5. MCP Tool Terakhir"
              detail={health.mcp.lastCallAt ? new Date(health.mcp.lastCallAt).toLocaleString('id-ID') : 'Belum ada panggilan'}
            />
          </div>
        )}
      </form>

      {!isOnboarding && (
        <>
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Tema Tampilan
              </label>
              <select
                value={theme}
                onChange={(e) => void setTheme(e.target.value as ThemeMode)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="system">Ikuti Sistem</option>
                <option value="light">Terang (Light)</option>
                <option value="dark">Gelap (Dark)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Zona Waktu
              </label>
              <select
                value={timeZone}
                onChange={(e) => void setTimeZone(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
                <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
                <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <WifiOff className="h-4 w-4 text-amber-500" />
                <span>Antrean Mutasi Offline ({pendingMutations.length})</span>
              </div>
              <button
                type="button"
                onClick={() => void flushOutbox()}
                disabled={pendingMutations.length === 0}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Sinkronkan Sekarang
              </button>
            </div>
            {pendingMutations.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Semua aksi sudah tersinkron.</p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {pendingMutations.map((m) => (
                  <li key={m.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-950">
                    <span>{m.kind} ({m.targetId})</span>
                    <span className="text-slate-400">{new Date(m.createdAt).toLocaleTimeString('id-ID')}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function DiagRow({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        {ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        ) : (
          <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
        )}
        <span className="text-slate-700 dark:text-slate-200">{label}</span>
      </div>
      <span className="text-slate-500 dark:text-slate-400">{detail}</span>
    </div>
  );
}
