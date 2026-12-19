import React from 'react';
import {
  Bell,
  CalendarClock,
  CheckSquare,
  Home,
  MessageSquare,
  Settings,
  WifiOff,
} from 'lucide-react';
import type { ConnectionStatus } from '../state/app-store.js';

export type NavTab = 'today' | 'chat' | 'cron' | 'tasks' | 'jobdesks' | 'reminders' | 'settings';

export interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  connectionStatus: ConnectionStatus;
  pendingMutationsCount: number;
  unreadCronCount?: number;
  chatSlot?: React.ReactNode;
  children: React.ReactNode;
}

const TAB_TITLES: Record<NavTab, string> = {
  today: 'Hari Ini',
  chat: 'Chat Hermes',
  cron: 'Cron & Laporan',
  tasks: 'Tugas',
  jobdesks: 'Jobdesk',
  reminders: 'Pengingat',
  settings: 'Pengaturan',
};

export function AppShell({
  activeTab,
  onSelectTab,
  connectionStatus,
  pendingMutationsCount,
  unreadCronCount = 0,
  chatSlot,
  children,
}: AppShellProps) {
  const statusBadge = (
    <div className="flex items-center gap-2">
      {pendingMutationsCount > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          <WifiOff className="h-3 w-3" />
          {pendingMutationsCount}
        </span>
      )}
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
          connectionStatus === 'online'
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
            : connectionStatus === 'syncing'
              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            connectionStatus === 'online'
              ? 'bg-emerald-500'
              : connectionStatus === 'syncing'
                ? 'bg-amber-500 animate-pulse'
                : 'bg-rose-500'
          }`}
        />
        ZimaOS
      </span>
    </div>
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Left Sidebar (>= 1024px) */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-white">Hermes Hub</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Today Hub • ZimaOS</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <SidebarBtn
            active={activeTab === 'today'}
            icon={<Home className="h-4 w-4" />}
            label="Hari Ini"
            onClick={() => onSelectTab('today')}
          />
          <SidebarBtn
            active={activeTab === 'cron'}
            icon={<CalendarClock className="h-4 w-4" />}
            label="Cron & Laporan"
            badge={unreadCronCount > 0 ? unreadCronCount : undefined}
            onClick={() => onSelectTab('cron')}
          />
          <SidebarBtn
            active={activeTab === 'jobdesks' || activeTab === 'tasks'}
            icon={<CheckSquare className="h-4 w-4" />}
            label="Jobdesk"
            onClick={() => onSelectTab('jobdesks')}
          />
          <SidebarBtn
            active={activeTab === 'reminders'}
            icon={<Bell className="h-4 w-4" />}
            label="Pengingat"
            onClick={() => onSelectTab('reminders')}
          />
          <SidebarBtn
            active={activeTab === 'settings'}
            icon={<Settings className="h-4 w-4" />}
            label="Pengaturan"
            onClick={() => onSelectTab('settings')}
          />
        </nav>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">Status</span>
            {statusBadge}
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar (< 1024px) */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-base font-bold text-slate-900 dark:text-white">{TAB_TITLES[activeTab]}</h1>
          <div className="flex items-center gap-2">
            {statusBadge}
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              aria-label="Pengaturan"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto pb-20 lg:pb-6">{children}</main>

        {/* Mobile Bottom Navigation (< 1024px) */}
        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
          <MobileNavBtn
            active={activeTab === 'today'}
            icon={<Home className="h-5 w-5" />}
            label="Hari Ini"
            onClick={() => onSelectTab('today')}
          />
          <MobileNavBtn
            active={activeTab === 'chat'}
            icon={<MessageSquare className="h-5 w-5" />}
            label="Chat"
            onClick={() => onSelectTab('chat')}
          />
          <MobileNavBtn
            active={activeTab === 'cron'}
            icon={<CalendarClock className="h-5 w-5" />}
            label="Cron"
            badge={unreadCronCount > 0 ? unreadCronCount : undefined}
            onClick={() => onSelectTab('cron')}
          />
          <MobileNavBtn
            active={activeTab === 'tasks' || activeTab === 'jobdesks' || activeTab === 'reminders'}
            icon={<CheckSquare className="h-5 w-5" />}
            label="Tugas"
            onClick={() => onSelectTab('tasks')}
          />
        </nav>
      </div>

      {/* Desktop Right Persistent Chat Dock (>= 1024px) */}
      {chatSlot && (
        <aside className="hidden w-[360px] shrink-0 flex-col border-l border-slate-200 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">
          {chatSlot}
        </aside>
      )}
    </div>
  );
}

function SidebarBtn({
  active,
  icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
        active
          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
      }`}
    >
      <span className="flex items-center gap-3">
        {icon}
        {label}
      </span>
      {badge !== undefined && (
        <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white">
          {badge}
        </span>
      )}
    </button>
  );
}

function MobileNavBtn({
  active,
  icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium ${
        active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
      }`}
    >
      <div className="relative">
        {icon}
        {badge !== undefined && (
          <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
            {badge}
          </span>
        )}
      </div>
      <span>{label}</span>
    </button>
  );
}
