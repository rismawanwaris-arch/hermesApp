import { describe, expect, it } from 'vitest';
import { OfflineOutbox } from '../src/lib/offline-outbox.js';

describe('OfflineOutbox', () => {
  const mkMemoryStorage = () => {
    const map = new Map<string, string>();
    return {
      get: async (k: string) => map.get(k) ?? null,
      set: async (k: string, v: string) => {
        map.set(k, v);
      },
      remove: async (k: string) => {
        map.delete(k);
      },
    };
  };

  it('queues offline reminder snooze & jobdesk toggle and flushes with X-Idempotency-Key on reconnect', async () => {
    const outbox = new OfflineOutbox(mkMemoryStorage());
    await outbox.enqueue({ kind: 'toggle_jobdesk', targetId: 'j1', payload: {} });
    await outbox.enqueue({
      kind: 'snooze_reminder',
      targetId: 'r1',
      payload: { untilIso: '2026-12-18T09:15:00.000Z' },
    });
    expect(await outbox.listPending()).toHaveLength(2);

    const calls: Array<{ kind: string; key: string }> = [];
    const res = await outbox.flush({
      toggleJobdesk: async (_id, key) => {
        calls.push({ kind: 'toggle', key });
      },
      snoozeReminder: async (_id, _until, key) => {
        calls.push({ kind: 'snooze', key });
      },
      completeReminder: async () => {},
    });

    expect(res).toEqual({ flushed: 2, remaining: 0 });
    expect(calls[0].key).toBeTruthy();
    expect(calls[1].key).toBeTruthy();
    expect(await outbox.listPending()).toHaveLength(0);
  });

  it('retains remaining mutations when network fails mid-flush', async () => {
    const outbox = new OfflineOutbox(mkMemoryStorage());
    await outbox.enqueue({ kind: 'complete_reminder', targetId: 'r1', payload: {} });
    const res = await outbox.flush({
      toggleJobdesk: async () => {},
      snoozeReminder: async () => {},
      completeReminder: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    expect(res).toEqual({ flushed: 0, remaining: 1 });
  });
});
