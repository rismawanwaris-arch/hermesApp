import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  CreateJobdeskInputSchema,
  UpdateJobdeskInputSchema,
  getDateKeyInTimezone,
  type CreateJobdeskInput,
  type Jobdesk,
  type UpdateJobdeskInput,
} from '@hermes-hub/shared';
import type { IdempotencyStore } from './idempotency.js';

interface JobdeskRow {
  id: string;
  title: string;
  notes: string | null;
  priority: 'low' | 'normal' | 'high';
  is_recurring_daily: number;
  due_date: string | null;
  source: 'user' | 'hermes' | 'cron';
  source_ref: string | null;
  status: 'active' | 'done' | 'archived';
  created_at: string;
  updated_at: string;
}

export class JobdeskNotFoundError extends Error {
  constructor(id: string) {
    super(`Jobdesk not found: ${id}`);
    this.name = 'JobdeskNotFoundError';
  }
}

export class JobdeskService {
  constructor(
    private readonly db: Database.Database,
    private readonly idem: IdempotencyStore,
    private readonly timeZone: string = 'Asia/Jakarta',
  ) {}

  private mapRow(row: JobdeskRow, completedTodaySet: Set<string>): Jobdesk {
    const isRecurring = row.is_recurring_daily === 1;
    const doneToday = isRecurring ? completedTodaySet.has(row.id) : row.status === 'done';
    return {
      id: row.id,
      title: row.title,
      notes: row.notes,
      priority: row.priority,
      isRecurringDaily: isRecurring,
      dueDate: row.due_date,
      source: row.source,
      sourceRef: row.source_ref,
      status: row.status,
      doneToday,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private getCompletedTodaySet(dateKey: string): Set<string> {
    const rows = this.db
      .prepare('SELECT jobdesk_id FROM jobdesk_daily_completions WHERE date_key = ?')
      .all(dateKey) as Array<{ jobdesk_id: string }>;
    return new Set(rows.map((r) => r.jobdesk_id));
  }

  getById(id: string, now: Date = new Date()): Jobdesk | null {
    const row = this.db.prepare('SELECT * FROM jobdesks WHERE id = ?').get(id) as JobdeskRow | undefined;
    if (!row) return null;
    const dateKey = getDateKeyInTimezone(now, this.timeZone);
    return this.mapRow(row, this.getCompletedTodaySet(dateKey));
  }

  list(
    filter: { scope?: 'today' | 'all' | 'done'; status?: 'active' | 'done' | 'archived' } = {},
    now: Date = new Date(),
  ): Jobdesk[] {
    const dateKey = getDateKeyInTimezone(now, this.timeZone);
    const completedSet = this.getCompletedTodaySet(dateKey);

    let rows: JobdeskRow[];
    if (filter.status) {
      rows = this.db
        .prepare('SELECT * FROM jobdesks WHERE status = ? ORDER BY created_at DESC')
        .all(filter.status) as JobdeskRow[];
    } else if (filter.scope === 'today') {
      rows = this.db
        .prepare("SELECT * FROM jobdesks WHERE status != 'archived' ORDER BY is_recurring_daily DESC, created_at DESC")
        .all() as JobdeskRow[];
    } else if (filter.scope === 'done') {
      rows = this.db
        .prepare("SELECT * FROM jobdesks WHERE status = 'done' ORDER BY updated_at DESC")
        .all() as JobdeskRow[];
    } else {
      rows = this.db
        .prepare("SELECT * FROM jobdesks WHERE status != 'archived' ORDER BY created_at DESC")
        .all() as JobdeskRow[];
    }

    return rows.map((r) => this.mapRow(r, completedSet));
  }

  create(rawInput: CreateJobdeskInput): Jobdesk {
    const input = CreateJobdeskInputSchema.parse(rawInput);
    const id = randomUUID();
    const nowIso = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO jobdesks (id, title, notes, priority, is_recurring_daily, due_date, source, source_ref, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .run(
        id,
        input.title,
        input.notes ?? null,
        input.priority,
        input.isRecurringDaily ? 1 : 0,
        input.dueDate ?? null,
        input.source,
        input.sourceRef ?? null,
        nowIso,
        nowIso,
      );

    return this.getById(id)!;
  }

  update(id: string, rawPatch: UpdateJobdeskInput): Jobdesk {
    const patch = UpdateJobdeskInputSchema.parse(rawPatch);
    const existing = this.db.prepare('SELECT * FROM jobdesks WHERE id = ?').get(id) as JobdeskRow | undefined;
    if (!existing) throw new JobdeskNotFoundError(id);

    const nowIso = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE jobdesks
         SET title = ?, notes = ?, priority = ?, is_recurring_daily = ?, due_date = ?, status = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        patch.title ?? existing.title,
        patch.notes !== undefined ? patch.notes : existing.notes,
        patch.priority ?? existing.priority,
        patch.isRecurringDaily !== undefined ? (patch.isRecurringDaily ? 1 : 0) : existing.is_recurring_daily,
        patch.dueDate !== undefined ? patch.dueDate : existing.due_date,
        patch.status ?? existing.status,
        nowIso,
        id,
      );

    return this.getById(id)!;
  }

  delete(id: string): boolean {
    const info = this.db.prepare('DELETE FROM jobdesks WHERE id = ?').run(id);
    return info.changes > 0;
  }

  toggle(
    id: string,
    opts: { dateKey?: string; now?: Date; idempotencyKey?: string } = {},
  ): Jobdesk {
    const now = opts.now ?? new Date();
    const dateKey = opts.dateKey ?? getDateKeyInTimezone(now, this.timeZone);

    const { value } = this.idem.run(opts.idempotencyKey, () => {
      const existing = this.db.prepare('SELECT * FROM jobdesks WHERE id = ?').get(id) as JobdeskRow | undefined;
      if (!existing) throw new JobdeskNotFoundError(id);

      const nowIso = now.toISOString();
      if (existing.is_recurring_daily === 1) {
        const doneRow = this.db
          .prepare('SELECT 1 FROM jobdesk_daily_completions WHERE jobdesk_id = ? AND date_key = ?')
          .get(id, dateKey);

        if (doneRow) {
          this.db
            .prepare('DELETE FROM jobdesk_daily_completions WHERE jobdesk_id = ? AND date_key = ?')
            .run(id, dateKey);
        } else {
          this.db
            .prepare('INSERT INTO jobdesk_daily_completions (jobdesk_id, date_key, completed_at) VALUES (?, ?, ?)')
            .run(id, dateKey, nowIso);
        }
        this.db.prepare('UPDATE jobdesks SET updated_at = ? WHERE id = ?').run(nowIso, id);
      } else {
        const nextStatus = existing.status === 'done' ? 'active' : 'done';
        this.db
          .prepare('UPDATE jobdesks SET status = ?, updated_at = ? WHERE id = ?')
          .run(nextStatus, nowIso, id);
      }

      return this.getById(id, now)!;
    });

    return value;
  }
}
