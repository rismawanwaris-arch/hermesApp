import type { OfflineMutation } from '@hermes-hub/shared';
import type { StorageAdapter } from './storage.js';
import { STORAGE_KEYS } from './storage.js';

export interface OutboxExecutor {
  toggleJobdesk(id: string, idempotencyKey: string): Promise<unknown>;
  snoozeReminder(id: string, untilIso: string, idempotencyKey: string): Promise<unknown>;
  completeReminder(id: string, idempotencyKey: string): Promise<unknown>;
}

function makeMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mut-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export class OfflineOutbox {
  constructor(private readonly storage: StorageAdapter) {}

  async listPending(): Promise<OfflineMutation[]> {
    const raw = await this.storage.get(STORAGE_KEYS.OFFLINE_OUTBOX);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as OfflineMutation[]) : [];
    } catch {
      return [];
    }
  }

  private async save(items: OfflineMutation[]): Promise<void> {
    await this.storage.set(STORAGE_KEYS.OFFLINE_OUTBOX, JSON.stringify(items));
  }

  async enqueue(input: Omit<OfflineMutation, 'id' | 'createdAt'>): Promise<OfflineMutation> {
    const item: OfflineMutation = {
      ...input,
      id: makeMutationId(),
      createdAt: new Date().toISOString(),
    };
    const current = await this.listPending();
    current.push(item);
    await this.save(current);
    return item;
  }

  async flush(executor: OutboxExecutor): Promise<{ flushed: number; remaining: number }> {
    const queue = await this.listPending();
    if (queue.length === 0) return { flushed: 0, remaining: 0 };

    let flushed = 0;
    const remaining: OfflineMutation[] = [];

    for (let i = 0; i < queue.length; i++) {
      const mut = queue[i];
      try {
        if (mut.kind === 'toggle_jobdesk') {
          await executor.toggleJobdesk(mut.targetId, mut.id);
        } else if (mut.kind === 'snooze_reminder') {
          const untilIso = String(mut.payload?.untilIso ?? '');
          await executor.snoozeReminder(mut.targetId, untilIso, mut.id);
        } else if (mut.kind === 'complete_reminder') {
          await executor.completeReminder(mut.targetId, mut.id);
        }
        flushed++;
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 404 || status === 409) {
          // Drop permanently invalid/conflict mutation
          flushed++;
        } else {
          remaining.push(...queue.slice(i));
          break;
        }
      }
    }

    await this.save(remaining);
    return { flushed, remaining: remaining.length };
  }
}
