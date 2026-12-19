import { describe, expect, it, vi } from 'vitest';
import { reconcileReminderNotifications } from '../src/lib/notifications.js';

describe('reconcileReminderNotifications', () => {
  it('schedules future active/snoozed reminders and cancels completed or stale IDs', async () => {
    const cancel = vi.fn(async () => {});
    const schedule = vi.fn(async () => {});
    const driver = {
      isNative: () => true,
      requestPermission: async () => true,
      getPendingIds: async () => [101, 202, 999],
      cancel,
      schedule,
    };

    const now = new Date('2026-12-18T05:00:00.000Z');
    const result = await reconcileReminderNotifications(
      [
        {
          id: 'r1',
          title: 'Backup ZimaOS',
          remindAt: '2026-12-18T07:00:00.000Z',
          repeatRule: 'none',
          status: 'active',
          source: 'user',
          notificationId: 101,
        },
        {
          id: 'r2',
          title: 'Selesai',
          remindAt: '2026-12-18T08:00:00.000Z',
          repeatRule: 'none',
          status: 'done',
          source: 'user',
          notificationId: 202,
        },
        {
          id: 'r3',
          title: 'Ditunda',
          remindAt: '2026-12-18T06:00:00.000Z',
          snoozedUntil: '2026-12-18T06:30:00.000Z',
          repeatRule: 'none',
          status: 'snoozed',
          source: 'user',
          notificationId: 303,
        },
      ],
      driver,
      now,
    );

    expect(result).toEqual({ scheduled: 2, cancelled: 2 });
    expect(cancel).toHaveBeenCalledWith([202, 999]);
    expect(schedule).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: 101, at: new Date('2026-12-18T07:00:00.000Z') }),
        expect.objectContaining({ id: 303, at: new Date('2026-12-18T06:30:00.000Z') }),
      ]),
    );
  });
});
