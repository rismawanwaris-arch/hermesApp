import React, { useState } from 'react';
import { Bell, CheckCircle2, Circle, Plus, Repeat, Trash2 } from 'lucide-react';
import type {
  CreateJobdeskInput,
  CreateReminderInput,
  Jobdesk,
  Priority,
  Reminder,
  RepeatRuleType,
} from '@hermes-hub/shared';

export interface TasksPageProps {
  mode: 'combined' | 'jobdesks' | 'reminders';
  initialSubtab?: 'jobdesks' | 'reminders';
  jobdesks: Jobdesk[];
  reminders: Reminder[];
  onCreateJobdesk: (input: CreateJobdeskInput) => Promise<void> | void;
  onToggleJobdesk: (id: string) => void;
  onDeleteJobdesk: (id: string) => void;
  onCreateReminder: (input: CreateReminderInput) => Promise<void> | void;
  onSnoozeReminder: (id: string, minutesOrTomorrow: number | 'tomorrow') => void;
  onCompleteReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
}

export function TasksPage({
  mode,
  initialSubtab = 'jobdesks',
  jobdesks,
  reminders,
  onCreateJobdesk,
  onToggleJobdesk,
  onDeleteJobdesk,
  onCreateReminder,
  onSnoozeReminder,
  onCompleteReminder,
  onDeleteReminder,
}: TasksPageProps) {
  const [subtab, setSubtab] = useState<'jobdesks' | 'reminders'>(
    mode === 'reminders' ? 'reminders' : mode === 'jobdesks' ? 'jobdesks' : initialSubtab,
  );

  // Jobdesk quick-add state
  const [jTitle, setJTitle] = useState('');
  const [jPriority, setJPriority] = useState<Priority>('normal');
  const [jRecurring, setJRecurring] = useState(false);

  // Reminder quick-add state
  const [rTitle, setRTitle] = useState('');
  const [rDateTime, setRDateTime] = useState(() => {
    const d = new Date(Date.now() + 3600_000);
    d.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [rRepeat, setRRepeat] = useState<RepeatRuleType>('none');

  const activeTab = mode === 'combined' ? subtab : mode;

  const handleAddJobdesk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jTitle.trim()) return;
    await onCreateJobdesk({
      title: jTitle.trim(),
      priority: jPriority,
      isRecurringDaily: jRecurring,
      source: 'user',
    });
    setJTitle('');
    setJRecurring(false);
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rTitle.trim() || !rDateTime) return;
    const iso = new Date(rDateTime).toISOString();
    await onCreateReminder({
      title: rTitle.trim(),
      remindAt: iso,
      repeatRule: rRepeat,
      source: 'user',
    });
    setRTitle('');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          {activeTab === 'jobdesks' ? 'Jobdesk & Checklist' : 'Pengingat'}
        </h2>
        {mode === 'combined' && (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setSubtab('jobdesks')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                subtab === 'jobdesks'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Jobdesk ({jobdesks.length})
            </button>
            <button
              type="button"
              onClick={() => setSubtab('reminders')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                subtab === 'reminders'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Pengingat ({reminders.filter((r) => r.status !== 'done').length})
            </button>
          </div>
        )}
      </div>

      {activeTab === 'jobdesks' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleAddJobdesk}
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <input
              type="text"
              placeholder="Tambah jobdesk baru..."
              value={jTitle}
              onChange={(e) => setJTitle(e.target.value)}
              className="min-w-[180px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={jPriority}
              onChange={(e) => setJPriority(e.target.value as Priority)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="low">Rendah</option>
              <option value="normal">Normal</option>
              <option value="high">Tinggi</option>
            </select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700">
              <input
                type="checkbox"
                checked={jRecurring}
                onChange={(e) => setJRecurring(e.target.checked)}
                className="rounded"
              />
              <span>Harian</span>
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </form>

          {jobdesks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
              Belum ada jobdesk. Tambahkan di atas atau minta Hermes lewat Chat.
            </div>
          ) : (
            <ul className="space-y-2">
              {jobdesks.map((j) => (
                <li
                  key={j.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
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
                    <div className="min-w-0">
                      <div
                        className={`truncate text-sm font-medium ${
                          j.doneToday
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {j.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {j.isRecurringDaily && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            <Repeat className="h-2.5 w-2.5" />
                            Harian
                          </span>
                        )}
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            j.source === 'hermes'
                              ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300'
                              : j.source === 'cron'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {j.source === 'hermes' ? 'Hermes' : j.source === 'cron' ? 'Cron' : 'Saya'}
                        </span>
                        {j.priority === 'high' && (
                          <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:bg-rose-950 dark:text-rose-300">
                            Prioritas Tinggi
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteJobdesk(j.id)}
                    aria-label="Hapus jobdesk"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleAddReminder}
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <input
              type="text"
              placeholder="Tambah pengingat baru..."
              value={rTitle}
              onChange={(e) => setRTitle(e.target.value)}
              className="min-w-[160px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="datetime-local"
              value={rDateTime}
              onChange={(e) => setRDateTime(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={rRepeat}
              onChange={(e) => setRRepeat(e.target.value as RepeatRuleType)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="none">Sekali</option>
              <option value="daily">Harian</option>
              <option value="weekdays">Hari Kerja</option>
              <option value="weekly">Mingguan</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </form>

          {reminders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
              Belum ada pengingat.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {reminders.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Bell className="h-4 w-4 shrink-0 text-amber-500" />
                      <span
                        className={`truncate text-sm font-semibold ${
                          r.status === 'done'
                            ? 'text-slate-400 line-through'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {r.title}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {new Date(r.snoozedUntil || r.remindAt).toLocaleString('id-ID', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                      {r.repeatRule !== 'none' && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium dark:bg-slate-800">
                          {r.repeatRule}
                        </span>
                      )}
                      {r.status === 'snoozed' && (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                          Ditunda
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {r.status !== 'done' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onSnoozeReminder(r.id, 15)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          +15m
                        </button>
                        <button
                          type="button"
                          onClick={() => onSnoozeReminder(r.id, 60)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          +1j
                        </button>
                        <button
                          type="button"
                          onClick={() => onSnoozeReminder(r.id, 'tomorrow')}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          Besok 08:00
                        </button>
                        <button
                          type="button"
                          onClick={() => onCompleteReminder(r.id)}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          Selesai
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(r.id)}
                      aria-label="Hapus pengingat"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
