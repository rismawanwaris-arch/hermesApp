import { useMemo, useState } from 'react';
import { CalendarClock, Check, MessageSquare, Pin, Play, Plus, Search } from 'lucide-react';
import type { ChatContext, CronJob, CronRun } from '@hermes-hub/shared';
import { MarkdownView } from '../components/MarkdownView.js';

export interface CronPageProps {
  crons: CronJob[];
  runs: CronRun[];
  selectedRunId?: string;
  onMarkRun: (runId: string, patch: { isRead?: boolean; isPinned?: boolean }) => void;
  onTriggerCron: (
    jobId: string,
  ) => Promise<{ supported: true; message: string } | { supported: false; reason: string; fallbackPrompt: string } | void>;
  onAskHermes: (ctx: ChatContext, prefillPrompt?: string) => void;
  onRequestNewCron: () => void;
}

export function CronPage({
  crons,
  runs,
  selectedRunId,
  onMarkRun,
  onTriggerCron,
  onAskHermes,
  onRequestNewCron,
}: CronPageProps) {
  const [search, setSearch] = useState('');
  const [filterJobId, setFilterJobId] = useState<string>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [activeRunId, setActiveRunId] = useState<string | undefined>(selectedRunId ?? runs[0]?.runId);
  const [triggerMsg, setTriggerMsg] = useState<string | null>(null);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runs.filter((r) => {
      if (filterJobId !== 'all' && r.jobId !== filterJobId) return false;
      if (unreadOnly && r.isRead) return false;
      if (q) {
        const hay = `${r.jobName} ${r.summaryPreview} ${r.outputMarkdown}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [runs, filterJobId, unreadOnly, search]);

  const activeRun =
    filteredRuns.find((r) => r.runId === activeRunId) ??
    runs.find((r) => r.runId === activeRunId) ??
    filteredRuns[0] ??
    null;

  const handleRunNow = async (jobId: string) => {
    setTriggerMsg(null);
    const res = await onTriggerCron(jobId);
    if (!res) return;
    if (res.supported) {
      setTriggerMsg(res.message);
    } else {
      onAskHermes(
        {
          type: 'cron_run',
          refId: jobId,
          title: `Jalankan Cron: ${jobId}`,
          excerpt: res.reason,
        },
        res.fallbackPrompt,
      );
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Cron & Arsip Laporan</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Jadwal read-only dari Hermes Agent & arsip hasil eksekusi
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestNewCron}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          Minta Cron Baru
        </button>
      </div>

      {triggerMsg && (
        <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
          {triggerMsg}
        </div>
      )}

      {/* Cron Jobs List */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {crons.map((c) => (
          <div
            key={c.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 shrink-0 text-indigo-500" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{c.name}</h3>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {c.state}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">{c.scheduleHuman}</p>
              {c.promptPreview && (
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{c.promptPreview}</p>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setFilterJobId(filterJobId === c.id ? 'all' : c.id)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {filterJobId === c.id ? 'Tampilkan Semua' : 'Filter Arsip'}
              </button>
              <button
                type="button"
                onClick={() => void handleRunNow(c.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Play className="h-3 w-3" />
                Jalankan Sekarang
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari arsip laporan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <button
          type="button"
          onClick={() => setUnreadOnly(!unreadOnly)}
          className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
            unreadOnly
              ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          Belum Dibaca
        </button>
      </div>

      {/* Archive Split View */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {filteredRuns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
              Tidak ada arsip laporan yang cocok.
            </div>
          ) : (
            filteredRuns.map((r) => (
              <button
                key={r.runId}
                type="button"
                onClick={() => {
                  setActiveRunId(r.runId);
                  if (!r.isRead) onMarkRun(r.runId, { isRead: true });
                }}
                className={`w-full rounded-2xl border p-3.5 text-left transition ${
                  activeRun?.runId === r.runId
                    ? 'border-indigo-500 bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{r.jobName}</span>
                  <div className="flex items-center gap-1.5">
                    {r.isPinned && <Pin className="h-3.5 w-3.5 text-amber-500" />}
                    {!r.isRead && <span className="h-2 w-2 rounded-full bg-indigo-600" />}
                  </div>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{r.summaryPreview}</p>
                <div className="mt-2 text-[11px] text-slate-400">
                  {new Date(r.startedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {activeRun ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{activeRun.jobName}</h3>
                  <div className="mt-0.5 text-xs text-slate-400">
                    {new Date(activeRun.startedAt).toLocaleString('id-ID')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onMarkRun(activeRun.runId, { isPinned: !activeRun.isPinned })}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      activeRun.isPinned
                        ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    {activeRun.isPinned ? 'Disematkan' : 'Sematkan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onMarkRun(activeRun.runId, { isRead: !activeRun.isRead })}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {activeRun.isRead ? 'Sudah Dibaca' : 'Tandai Dibaca'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAskHermes({
                        type: 'cron_run',
                        refId: activeRun.runId,
                        title: activeRun.jobName,
                        excerpt: activeRun.summaryPreview,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Tanya Hermes
                  </button>
                </div>
              </div>
              <div className="mt-4">
                <MarkdownView content={activeRun.outputMarkdown} />
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
              Pilih laporan cron di sebelah kiri untuk membaca detailnya.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
