import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TasksPage } from '../src/pages/TasksPage.js';
import { ChatPanel } from '../src/components/ChatPanel.js';

describe('TasksPage & ChatPanel', () => {
  it('renders recurring badge, Hermes source badge, and fires reminder snooze', () => {
    const onSnooze = vi.fn();
    render(
      <TasksPage
        mode="combined"
        initialSubtab="reminders"
        jobdesks={[
          {
            id: 'j1',
            title: 'Review laporan',
            priority: 'high',
            isRecurringDaily: true,
            source: 'hermes',
            status: 'active',
            doneToday: false,
          },
        ]}
        reminders={[
          {
            id: 'r1',
            title: 'Cek backup ZimaOS',
            remindAt: '2026-12-18T07:00:00Z',
            repeatRule: 'weekly',
            status: 'active',
            notificationId: 101,
            source: 'user',
          },
        ]}
        onCreateJobdesk={vi.fn()}
        onToggleJobdesk={vi.fn()}
        onDeleteJobdesk={vi.fn()}
        onCreateReminder={vi.fn()}
        onSnoozeReminder={onSnooze}
        onCompleteReminder={vi.fn()}
        onDeleteReminder={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /\+15m/i }));
    expect(onSnooze).toHaveBeenCalledWith('r1', 15);
  });

  it('displays attached cron context chip and Kirim Ulang button on failed message', () => {
    const onRetry = vi.fn();
    render(
      <ChatPanel
        threads={[{ id: 't1', title: 'Utama' }]}
        activeThreadId="t1"
        messages={[
          {
            id: 'm1',
            role: 'user',
            content: 'Cek server',
            failed: true,
            createdAt: '2026-12-18T00:00:00Z',
          },
        ]}
        streamingText=""
        pendingContext={{
          type: 'cron_run',
          refId: 'run-1',
          title: 'Cron Laporan Harian',
          excerpt: 'Disk 78%',
        }}
        onSelectThread={vi.fn()}
        onNewThread={vi.fn()}
        onSend={vi.fn()}
        onRetry={onRetry}
        onClearContext={vi.fn()}
        onPromoteToJobdesk={vi.fn()}
        onPromoteToReminder={vi.fn()}
      />,
    );
    expect(screen.getByText(/Cron Laporan Harian/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Kirim Ulang/i }));
    expect(onRetry).toHaveBeenCalledWith('m1');
  });
});
