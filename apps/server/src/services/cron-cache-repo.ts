import type Database from 'better-sqlite3';
import { getDateKeyInTimezone, type CronRun } from '@hermes-hub/shared';

export interface CronRunInput {
  runId: string;
  jobId: string;
  jobName: string;
  startedAt: string;
  endedAt?: string | null;
  status: 'success' | 'failed' | 'running';
  summaryPreview: string;
  outputMarkdown: string;
}

interface CronRunRow {
  run_id: string;
  job_id: string;
  job_name: string;
  started_at: string;
  ended_at: string | null;
  status: 'success' | 'failed' | 'running';
  summary_preview: string;
  output_markdown: string;
  is_read: number;
  is_pinned: number;
  notified_at: string | null;
}

export class CronCacheRepo {
  constructor(
    private readonly db: Database.Database,
    private readonly timeZone: string = 'Asia/Jakarta',
  ) {}

  private mapRow(row: CronRunRow): CronRun {
    return {
      runId: row.run_id,
      jobId: row.job_id,
      jobName: row.job_name,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      status: row.status,
      summaryPreview: row.summary_preview,
      outputMarkdown: row.output_markdown,
      isRead: row.is_read === 1,
      isPinned: row.is_pinned === 1,
    };
  }

  upsertRuns(runs: CronRunInput[]): { added: number; newlyFailed: CronRun[] } {
    let added = 0;
    const newlyFailed: CronRun[] = [];

    const tx = this.db.transaction(() => {
      for (const run of runs) {
        const existing = this.db
          .prepare('SELECT run_id, status FROM cron_run_cache WHERE run_id = ?')
          .get(run.runId) as { run_id: string; status: string } | undefined;

        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO cron_run_cache (run_id, job_id, job_name, started_at, ended_at, status, summary_preview, output_markdown)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              run.runId,
              run.jobId,
              run.jobName,
              run.startedAt,
              run.endedAt ?? null,
              run.status,
              run.summaryPreview,
              run.outputMarkdown,
            );
          added++;
          if (run.status === 'failed') {
            newlyFailed.push(this.getRun(run.runId)!);
          }
        } else if (existing.status === 'running' && run.status !== 'running') {
          this.db
            .prepare(
              `UPDATE cron_run_cache
               SET ended_at = ?, status = ?, summary_preview = ?, output_markdown = ?
               WHERE run_id = ?`,
            )
            .run(run.endedAt ?? null, run.status, run.summaryPreview, run.outputMarkdown, run.runId);
          if (run.status === 'failed') {
            newlyFailed.push(this.getRun(run.runId)!);
          }
        }
      }
    });

    tx();
    return { added, newlyFailed };
  }

  getRun(runId: string): CronRun | null {
    const row = this.db.prepare('SELECT * FROM cron_run_cache WHERE run_id = ?').get(runId) as CronRunRow | undefined;
    return row ? this.mapRow(row) : null;
  }

  listRuns(jobId?: string, opts: { unreadOnly?: boolean; limit?: number } = {}): CronRun[] {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (jobId) {
      clauses.push('job_id = ?');
      params.push(jobId);
    }
    if (opts.unreadOnly) {
      clauses.push('is_read = 0');
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = opts.limit ? `LIMIT ${Number(opts.limit)}` : '';

    const rows = this.db
      .prepare(`SELECT * FROM cron_run_cache ${where} ORDER BY is_pinned DESC, started_at DESC ${limit}`)
      .all(...params) as CronRunRow[];

    return rows.map((r) => this.mapRow(r));
  }

  updateRunState(runId: string, patch: { isRead?: boolean; isPinned?: boolean }): CronRun | null {
    const existing = this.db.prepare('SELECT * FROM cron_run_cache WHERE run_id = ?').get(runId) as CronRunRow | undefined;
    if (!existing) return null;

    this.db
      .prepare('UPDATE cron_run_cache SET is_read = ?, is_pinned = ? WHERE run_id = ?')
      .run(
        patch.isRead !== undefined ? (patch.isRead ? 1 : 0) : existing.is_read,
        patch.isPinned !== undefined ? (patch.isPinned ? 1 : 0) : existing.is_pinned,
        runId,
      );

    return this.getRun(runId);
  }

  getLatestRun(): CronRun | null {
    const row = this.db
      .prepare('SELECT * FROM cron_run_cache ORDER BY started_at DESC LIMIT 1')
      .get() as CronRunRow | undefined;
    return row ? this.mapRow(row) : null;
  }

  getTodayStats(dateKey: string): { done: number; total: number; failed: number } {
    const rows = this.db.prepare('SELECT started_at, status FROM cron_run_cache').all() as Array<{
      started_at: string;
      status: string;
    }>;

    let done = 0;
    let total = 0;
    let failed = 0;

    for (const r of rows) {
      const d = new Date(r.started_at);
      if (Number.isNaN(d.getTime())) continue;
      if (getDateKeyInTimezone(d, this.timeZone) !== dateKey) continue;
      total++;
      if (r.status === 'success') done++;
      if (r.status === 'failed') failed++;
    }

    return { done, total, failed };
  }
}
