import { describe, expect, it } from 'vitest';
import {
  getDateKeyInTimezone,
  computeNextReminderAt,
  formatCronHuman,
  CreateJobdeskInputSchema,
  CreateReminderInputSchema,
} from '../src/index.js';

describe('shared time & schema helpers', () => {
  it('computes distinct Asia/Jakarta date keys across WIB midnight on same UTC day', () => {
    const beforeMidnightWib = new Date('2026-12-18T16:30:00.000Z'); // 23:30 WIB Dec 18
    const afterMidnightWib = new Date('2026-12-18T17:15:00.000Z');  // 00:15 WIB Dec 19
    expect(getDateKeyInTimezone(beforeMidnightWib, 'Asia/Jakarta')).toBe('2026-12-18');
    expect(getDateKeyInTimezone(afterMidnightWib, 'Asia/Jakarta')).toBe('2026-12-19');
  });

  it('advances weekday reminder from Friday to Monday in Asia/Jakarta', () => {
    const friday0900Wib = '2026-12-18T02:00:00.000Z'; // Friday 09:00 WIB
    const next = computeNextReminderAt(friday0900Wib, 'weekdays', 'Asia/Jakarta');
    expect(next).toBe('2026-12-21T02:00:00.000Z'); // Monday 09:00 WIB
  });

  it('returns null next time for one-off reminder', () => {
    expect(computeNextReminderAt('2026-12-18T07:00:00.000Z', 'none')).toBeNull();
  });

  it('humanizes common cron expressions in Indonesian', () => {
    expect(formatCronHuman('0 7 * * *')).toBe('Setiap hari • 07:00');
    expect(formatCronHuman('0 */6 * * *')).toBe('Setiap 6 jam');
    expect(formatCronHuman('0 18 * * 5')).toBe('Setiap Jumat • 18:00');
  });

  it('validates jobdesk and reminder creation payloads', () => {
    const j = CreateJobdeskInputSchema.parse({ title: 'Cek backup', isRecurringDaily: true });
    expect(j.priority).toBe('normal');
    expect(j.source).toBe('user');
    expect(() => CreateReminderInputSchema.parse({ title: '', remindAt: 'bad-date' })).toThrow();
  });
});
