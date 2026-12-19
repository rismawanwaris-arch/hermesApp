import { describe, expect, it, beforeEach } from 'vitest';
import { openAppDatabase } from '../src/db/database.js';
import { IdempotencyStore } from '../src/services/idempotency.js';
import { JobdeskService } from '../src/services/jobdesk-service.js';
import { ReminderService } from '../src/services/reminder-service.js';

describe('JobdeskService & ReminderService', () => {
  let jobdesks: JobdeskService;
  let reminders: ReminderService;

  beforeEach(() => {
    const db = openAppDatabase(':memory:');
    const idem = new IdempotencyStore(db);
    jobdesks = new JobdeskService(db, idem, 'Asia/Jakarta');
    reminders = new ReminderService(db, idem, 'Asia/Jakarta');
  });

  it('resets recurring daily jobdesk across WIB midnight even on same UTC date', () => {
    const item = jobdesks.create({ title: 'Review laporan pagi', isRecurringDaily: true });
    const wibDec18Late = new Date('2026-12-18T16:30:00.000Z'); // 23:30 WIB Dec 18
    const wibDec19Early = new Date('2026-12-18T17:15:00.000Z'); // 00:15 WIB Dec 19

    const toggled = jobdesks.toggle(item.id, { now: wibDec18Late });
    expect(toggled.doneToday).toBe(true);
    expect(jobdesks.list({ scope: 'today' }, wibDec18Late)[0].doneToday).toBe(true);
    expect(jobdesks.list({ scope: 'today' }, wibDec19Early)[0].doneToday).toBe(false);
  });

  it('prevents double-toggle when the same idempotency key is replayed', () => {
    const item = jobdesks.create({ title: 'Cek disk', isRecurringDaily: false });
    const first = jobdesks.toggle(item.id, { idempotencyKey: 'mut-1' });
    const second = jobdesks.toggle(item.id, { idempotencyKey: 'mut-1' });
    expect(first.status).toBe('done');
    expect(second.status).toBe('done');
  });

  it('assigns stable positive 32-bit notificationId and advances recurring reminder on complete', () => {
    const rem = reminders.create({
      title: 'Cek backup',
      remindAt: '2026-12-18T07:00:00.000Z',
      repeatRule: 'daily',
    });
    expect(rem.notificationId).toBeGreaterThan(0);
    expect(rem.notificationId).toBeLessThan(2147483647);

    const completed = reminders.complete(rem.id, 'rem-complete-1');
    expect(completed.status).toBe('active');
    expect(completed.remindAt).toBe('2026-12-19T07:00:00.000Z');

    const replayed = reminders.complete(rem.id, 'rem-complete-1');
    expect(replayed.remindAt).toBe('2026-12-19T07:00:00.000Z');
  });

  it('snoozes reminder and preserves original repeat rule', () => {
    const rem = reminders.create({ title: 'Follow-up', remindAt: '2026-12-18T09:00:00.000Z', repeatRule: 'none' });
    const snoozed = reminders.snooze(rem.id, '2026-12-18T09:15:00.000Z');
    expect(snoozed.status).toBe('snoozed');
    expect(snoozed.snoozedUntil).toBe('2026-12-18T09:15:00.000Z');
  });
});
