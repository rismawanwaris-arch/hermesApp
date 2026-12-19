import { randomInt, randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  CreateReminderInputSchema,
  UpdateReminderInputSchema,
  computeNextReminderAt,
  type CreateReminderInput,
  type Reminder,
  type UpdateReminderInput,
} from '@hermes-hub/shared';
import type { IdempotencyStore } from './idempotency.js';

interface ReminderRow {
  id: string;
  title: string;
  notes: string | null;
  remind_at: string;
  repeat_rule: 'none' | 'daily' | 'weekdays' | 'weekly';
  status: 'active' | 'snoozed' | 'done';
  snoozed_until: string | null;
  source: 'user' | 'hermes' | 'cron';
  notification_id: number;
  created_at: string;
  updated_at: string;
}

export class ReminderNotFoundError extends Error {
  constructor(id: string) {
    super(`Reminder not found: ${id}`);
    this.name = 'ReminderNotFoundError';
  }
}

export class ReminderService {
  constructor(
    private readonly db: Database.Database,
    private readonly idem: IdempotencyStore,
    private readonly timeZone: string = 'Asia/Jakarta',
  ) {}

  private mapRow(row: ReminderRow): Reminder {
    return {
      id: row.id,
      title: row.title,
      notes: row.notes,
      remindAt: row.remind_at,
      repeatRule: row.repeat_rule,
      status: row.status,
      snoozedUntil: row.snoozed_until,
      source: row.source,
      notificationId: row.notification_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  getById(id: string): Reminder | null {
    const row = this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id) as ReminderRow | undefined;
    return row ? this.mapRow(row) : null;
  }

  list(filter: { status?: 'active' | 'snoozed' | 'done' } = {}): Reminder[] {
    let rows: ReminderRow[];
    if (filter.status) {
      rows = this.db
        .prepare('SELECT * FROM reminders WHERE status = ? ORDER BY remind_at ASC')
        .all(filter.status) as ReminderRow[];
    } else {
      rows = this.db
        .prepare("SELECT * FROM reminders ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'snoozed' THEN 1 ELSE 2 END, remind_at ASC")
        .all() as ReminderRow[];
    }
    return rows.map((r) => this.mapRow(r));
  }

  create(rawInput: CreateReminderInput): Reminder {
    const input = CreateReminderInputSchema.parse(rawInput);
    const id = randomUUID();
    const notificationId = randomInt(1000, 2147483646);
    const nowIso = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO reminders (id, title, notes, remind_at, repeat_rule, status, snoozed_until, source, notification_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'active', NULL, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.title,
        input.notes ?? null,
        input.remindAt,
        input.repeatRule,
        input.source,
        notificationId,
        nowIso,
        nowIso,
      );

    return this.getById(id)!;
  }

  update(id: string, rawPatch: UpdateReminderInput): Reminder {
    const patch = UpdateReminderInputSchema.parse(rawPatch);
    const existing = this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id) as ReminderRow | undefined;
    if (!existing) throw new ReminderNotFoundError(id);

    const nowIso = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE reminders
         SET title = ?, notes = ?, remind_at = ?, repeat_rule = ?, status = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        patch.title ?? existing.title,
        patch.notes !== undefined ? patch.notes : existing.notes,
        patch.remindAt ?? existing.remind_at,
        patch.repeatRule ?? existing.repeat_rule,
        patch.status ?? existing.status,
        nowIso,
        id,
      );

    return this.getById(id)!;
  }

  delete(id: string): boolean {
    const info = this.db.prepare('DELETE FROM reminders WHERE id = ?').run(id);
    return info.changes > 0;
  }

  snooze(id: string, untilIso: string, idempotencyKey?: string): Reminder {
    const { value } = this.idem.run(idempotencyKey, () => {
      const existing = this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id) as ReminderRow | undefined;
      if (!existing) throw new ReminderNotFoundError(id);

      const nowIso = new Date().toISOString();
      this.db
        .prepare("UPDATE reminders SET status = 'snoozed', snoozed_until = ?, updated_at = ? WHERE id = ?")
        .run(untilIso, nowIso, id);

      return this.getById(id)!;
    });

    return value;
  }

  complete(id: string, idempotencyKey?: string): Reminder {
    const { value } = this.idem.run(idempotencyKey, () => {
      const existing = this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id) as ReminderRow | undefined;
      if (!existing) throw new ReminderNotFoundError(id);

      const nowIso = new Date().toISOString();
      const nextAt = computeNextReminderAt(existing.remind_at, existing.repeat_rule, this.timeZone);

      if (nextAt) {
        this.db
          .prepare(
            "UPDATE reminders SET remind_at = ?, status = 'active', snoozed_until = NULL, updated_at = ? WHERE id = ?",
          )
          .run(nextAt, nowIso, id);
      } else {
        this.db
          .prepare("UPDATE reminders SET status = 'done', snoozed_until = NULL, updated_at = ? WHERE id = ?")
          .run(nowIso, id);
      }

      return this.getById(id)!;
    });

    return value;
  }
}
