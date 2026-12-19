import { ArrowRight, Bell, CheckCircle2, Circle, Clock, MessageSquare, Sparkles } from 'lucide-react';
import type { ChatContext, TodaySummary } from '@hermes-hub/shared';
import type { NavTab } from '../components/AppShell.js';

export interface TodayPageProps {
  summary: TodaySummary | null;
  onToggleJobdesk: (id: string) => void;
  onCompleteReminder: (id: string) => void;
  onSnoozeReminder: (id: string, minutes: number) => void;
  onOpenReport: (runId: string) => void;
  onAskHermes: (ctx: ChatContext) => void;
  onOpenChat: () => void;
  onNavigate: (tab: NavTab) => void;
}

export function TodayPage({
  summary,
  onToggleJobdesk,
  onCompleteReminder,
  onSnoozeReminder,
  onOpenReport,
  onAskHermes,
  onOpenChat,
  onNavigate,
}: TodayPageProps) {
  const stats = summary?.stats ?? {
    cronsDoneToday: 0,
    cronsTotalToday: 0,
    cronsFailedToday: 0,
    jobdesksDone: 0,
    jobdesksTotal: 0,
    remindersActive: 0,
  };
  const latest = summary?.latestCronRun ?? null;
  const jobdesks = summary?.jobdesks ?? [];
  const reminders = summary?.upcomingReminders ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      {/* Header Greeting */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Ringkasan Hari Ini</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {summary?.dateKey ? `Tanggal ${summary.dateKey} • WIB` : 'Memuat ringkasan...'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenChat}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 lg:hidden"
        >
          <MessageSquare className="h-4 w-4" />
          Chat Hermes
        </button>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('cron')}
          className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Cron Hari Ini</div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {stats.cronsDoneToday}/{stats.cronsTotalToday}
          </div>
          {stats.cronsFailedToday > 0 && (
            <div className="mt-0.5 text-[11px] font-semibold text-rose-600">{stats.cronsFailedToday} gagal</div>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('jobdesks')}
          className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Jobdesk</div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {stats.jobdesksDone}/{stats.jobdesksTotal}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">Selesai</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reminders')}
          className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Pengingat</div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{stats.remindersActive}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">Aktif</div>
        </button>
      </div>

      {/* Latest Cron Daily Report Card */}
      <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white p-4 shadow-xs dark:border-indigo-900/60 dark:from-indigo-950/40 dark:to-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200">
              <Sparkles className="h-3 w-3" />
              Laporan Cron Terbaru
            </span>
            <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
              {latest ? latest.jobName : 'Belum ada laporan cron'}
            </h3>
          </div>
          {latest && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                latest.status === 'success'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : latest.status === 'failed'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-700'
              }`}
            >
              {latest.status === 'success' ? 'Sukses' : latest.status === 'failed' ? 'Gagal' : 'Berjalan'}
            </span>
          )}
        </div>

        {latest ? (
          <>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{latest.summaryPreview}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenReport(latest.runId)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Baca Lengkap
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onAskHermes({
                    type: 'cron_run',
                    refId: latest.runId,
                    title: latest.jobName,
                    excerpt: latest.summaryPreview,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Tanya Hermes
              </button>
            </div>
          </>
        ) : (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Menunggu eksekusi cron pertama dari Hermes Agent.
          </p>
        )}
      </section>

      {/* Jobdesk Hari Ini */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Jobdesk Hari Ini</h3>
          <button
            type="button"
            onClick={() => onNavigate('jobdesks')}
            className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Lihat Semua
          </button>
        </div>

        {jobdesks.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Belum ada jobdesk aktif hari ini.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {jobdesks.slice(0, 5).map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-3 py-2.5">
                <button
                  type="button"
                  onClick={() => onToggleJobdesk(j.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  {j.doneToday ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600" />
                  )}
                  <span
                    className={`truncate text-sm ${
                      j.doneToday
                        ? 'text-slate-400 line-through dark:text-slate-500'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {j.title}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  {j.isRecurringDaily && (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Harian
                    </span>
                  )}
                  {j.source === 'hermes' && (
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                      Hermes
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Pengingat Mendatang */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pengingat Mendatang</h3>
          <button
            type="button"
            onClick={() => onNavigate('reminders')}
            className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Kelola
          </button>
        </div>

        {reminders.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Tidak ada pengingat mendatang.</p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {reminders.slice(0, 4).map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Bell className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{r.title}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <Clock className="h-3 w-3" />
                    {new Date(r.snoozedUntil || r.remindAt).toLocaleString('id-ID', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSnoozeReminder(r.id, 15)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-white dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    +15m
                  </button>
                  <button
                    type="button"
                    onClick={() => onCompleteReminder(r.id)}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    Selesai
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
