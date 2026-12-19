import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TodayPage } from '../src/pages/TodayPage.js';
import { CronPage } from '../src/pages/CronPage.js';

describe('TodayPage & CronPage', () => {
  it('renders Today Hub metrics, latest daily report card, and triggers Tanya Hermes handoff', () => {
    const onAskHermes = vi.fn();
    render(
      <TodayPage
        summary={{
          dateKey: '2026-12-18',
          stats: {
            cronsDoneToday: 2,
            cronsTotalToday: 3,
            cronsFailedToday: 0,
            jobdesksDone: 1,
            jobdesksTotal: 4,
            remindersActive: 2,
          },
          latestCronRun: {
            runId: 'run-1',
            jobId: 'daily',
            jobName: 'Cron Laporan Harian',
            startedAt: '2026-12-18T00:00:00Z',
            endedAt: '2026-12-18T00:00:15Z',
            status: 'success',
            summaryPreview: 'Semua container ZimaOS sehat.',
            outputMarkdown: '## Laporan Harian\nSemua sehat.',
            isRead: false,
            isPinned: false,
          },
          jobdesks: [],
          upcomingReminders: [],
        }}
        onToggleJobdesk={vi.fn()}
        onCompleteReminder={vi.fn()}
        onSnoozeReminder={vi.fn()}
        onOpenReport={vi.fn()}
        onAskHermes={onAskHermes}
        onOpenChat={vi.fn()}
        onNavigate={vi.fn()}
      />,
    );
    expect(screen.getByText('Cron Laporan Harian')).toBeTruthy();
    expect(screen.getByText('1/4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tanya Hermes/i }));
    expect(onAskHermes).toHaveBeenCalledWith(expect.objectContaining({ refId: 'run-1', type: 'cron_run' }));
  });

  it('filters cron runs by search query and shows Markdown report content', () => {
    render(
      <CronPage
        crons={[
          {
            id: 'daily',
            name: 'Cron Laporan Harian',
            schedule: '0 7 * * *',
            scheduleHuman: 'Setiap hari • 07:00',
            state: 'scheduled',
            lastStatus: 'success',
            lastRunAt: '2026-12-18T00:00:00Z',
          },
        ]}
        runs={[
          {
            runId: 'r1',
            jobId: 'daily',
            jobName: 'Cron Laporan Harian',
            startedAt: '2026-12-18T00:00:00Z',
            endedAt: '2026-12-18T00:00:10Z',
            status: 'success',
            summaryPreview: 'Disk 78%',
            outputMarkdown: '**Temuan:** Disk 78%',
            isRead: false,
            isPinned: false,
          },
        ]}
        onMarkRun={vi.fn()}
        onTriggerCron={vi.fn()}
        onAskHermes={vi.fn()}
        onRequestNewCron={vi.fn()}
      />,
    );
    expect(screen.getAllByText(/Disk 78%/).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByPlaceholderText(/Cari arsip laporan/i), { target: { value: 'tidak-ada' } });
    expect(screen.getByText(/Tidak ada arsip/i)).toBeTruthy();
  });
});
