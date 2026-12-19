import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { formatCronHuman, type CronJob } from '@hermes-hub/shared';
import type { CronRunInput } from '../services/cron-cache-repo.js';

interface RawCronJob {
  id?: string;
  job_id?: string;
  name?: string;
  title?: string;
  schedule?: string;
  cron?: string;
  state?: 'scheduled' | 'paused' | 'running' | 'disabled';
  enabled?: boolean;
  lastStatus?: 'success' | 'failed' | 'running' | 'unknown';
  last_status?: 'success' | 'failed' | 'running' | 'unknown';
  lastRunAt?: string | null;
  last_run_at?: string | null;
  nextRunAt?: string | null;
  next_run_at?: string | null;
  prompt?: string | null;
  promptPreview?: string | null;
}

export class HermesDataReader {
  constructor(
    private readonly hermesDataDir: string,
    private readonly snapshotBaseDir: string = os.tmpdir(),
  ) {}

  private findJobsJsonPath(): string | null {
    const direct = path.join(this.hermesDataDir, 'cron', 'jobs.json');
    if (fs.existsSync(direct)) return direct;

    const profilesDir = path.join(this.hermesDataDir, 'profiles');
    if (fs.existsSync(profilesDir)) {
      try {
        for (const entry of fs.readdirSync(profilesDir, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            const candidate = path.join(profilesDir, entry.name, 'cron', 'jobs.json');
            if (fs.existsSync(candidate)) return candidate;
          }
        }
      } catch {
        // ignore unreadable profiles dir
      }
    }
    return null;
  }

  private findStateDbPath(): string | null {
    const direct = path.join(this.hermesDataDir, 'state.db');
    if (fs.existsSync(direct)) return direct;

    const profilesDir = path.join(this.hermesDataDir, 'profiles');
    if (fs.existsSync(profilesDir)) {
      try {
        for (const entry of fs.readdirSync(profilesDir, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            const candidate = path.join(profilesDir, entry.name, 'state.db');
            if (fs.existsSync(candidate)) return candidate;
          }
        }
      } catch {
        // ignore
      }
    }
    return null;
  }

  async readJobs(): Promise<CronJob[]> {
    const jobsPath = this.findJobsJsonPath();
    if (!jobsPath) return [];

    const raw = fs.readFileSync(jobsPath, 'utf-8');
    const parsed = JSON.parse(raw) as unknown;

    let rawList: RawCronJob[] = [];
    if (Array.isArray(parsed)) {
      rawList = parsed as RawCronJob[];
    } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { jobs?: unknown }).jobs)) {
      rawList = (parsed as { jobs: RawCronJob[] }).jobs;
    }

    return rawList.map((item, idx) => {
      const id = String(item.id ?? item.job_id ?? `job-${idx + 1}`);
      const name = String(item.name ?? item.title ?? id);
      const schedule = String(item.schedule ?? item.cron ?? '0 * * * *');
      const state = item.state ?? (item.enabled === false ? 'disabled' : 'scheduled');
      const lastStatus = item.lastStatus ?? item.last_status ?? 'unknown';
      const lastRunAt = item.lastRunAt ?? item.last_run_at ?? null;
      const nextRunAt = item.nextRunAt ?? item.next_run_at ?? null;
      const promptPreview = item.promptPreview ?? item.prompt ?? null;

      return {
        id,
        name,
        schedule,
        scheduleHuman: formatCronHuman(schedule),
        state,
        lastStatus,
        lastRunAt,
        nextRunAt,
        promptPreview,
      };
    });
  }

  private summarizeMarkdown(md: string): string {
    const plain = md
      .replace(/^#+\s+/gm, '')
      .replace(/[*_`>-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return plain.length > 180 ? `${plain.slice(0, 177)}...` : plain || '(Tanpa ringkasan)';
  }

  async readCronRuns(): Promise<CronRunInput[]> {
    const jobs = await this.readJobs();
    const jobNameById = new Map(jobs.map((j) => [j.id, j.name]));

    const runsFromDb = this.readRunsFromStateDbSnapshot(jobNameById);
    const runsFromFiles = this.readRunsFromOutputFiles(jobNameById);

    const byId = new Map<string, CronRunInput>();
    for (const r of [...runsFromDb, ...runsFromFiles]) {
      byId.set(r.runId, r);
    }
    return Array.from(byId.values());
  }

  private readRunsFromStateDbSnapshot(jobNameById: Map<string, string>): CronRunInput[] {
    const srcDbPath = this.findStateDbPath();
    if (!srcDbPath) return [];

    const maxRetries = 3;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const snapDir = fs.mkdtempSync(path.join(this.snapshotBaseDir, 'hermes-snapshot-'));
      let db: Database.Database | null = null;
      try {
        const dstDbPath = path.join(snapDir, 'state.db');
        fs.copyFileSync(srcDbPath, dstDbPath);
        for (const suffix of ['-wal', '-shm']) {
          const sideSrc = `${srcDbPath}${suffix}`;
          if (fs.existsSync(sideSrc)) {
            fs.copyFileSync(sideSrc, `${dstDbPath}${suffix}`);
          }
        }

        db = new Database(dstDbPath, { readonly: true });
        db.pragma('query_only = ON');

        const sessionsTable = db
          .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sessions'")
          .get();
        if (!sessionsTable) return [];

        const sessions = db
          .prepare("SELECT id, started_at, ended_at FROM sessions WHERE id LIKE 'cron_%' ORDER BY started_at DESC LIMIT 100")
          .all() as Array<{ id: string; started_at: string; ended_at: string | null }>;

        const messagesTable = db
          .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='messages'")
          .get();

        const results: CronRunInput[] = [];
        for (const sess of sessions) {
          const match = /^cron_(.+?)_(\d+)$/.exec(sess.id);
          const jobId = match ? match[1] : sess.id.replace(/^cron_/, '');
          const jobName = jobNameById.get(jobId) ?? jobId;

          let outputMarkdown = '';
          if (messagesTable) {
            const msg = db
              .prepare(
                "SELECT content FROM messages WHERE session_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1",
              )
              .get(sess.id) as { content: string } | undefined;
            outputMarkdown = msg?.content ?? '';
          }

          const status: 'success' | 'failed' | 'running' = !sess.ended_at
            ? 'running'
            : outputMarkdown.toLowerCase().includes('error:') || outputMarkdown.toLowerCase().includes('failed')
              ? 'failed'
              : 'success';

          results.push({
            runId: sess.id,
            jobId,
            jobName,
            startedAt: sess.started_at,
            endedAt: sess.ended_at,
            status,
            summaryPreview: this.summarizeMarkdown(outputMarkdown),
            outputMarkdown: outputMarkdown || '_Belum ada output._',
          });
        }

        return results;
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code ?? '';
        const isTransient = code === 'SQLITE_CORRUPT' || code === 'SQLITE_BUSY';
        if (!isTransient || attempt === maxRetries) {
          throw err;
        }
      } finally {
        if (db) {
          try {
            db.close();
          } catch {
            // ignore close errors
          }
        }
        fs.rmSync(snapDir, { recursive: true, force: true });
      }
    }

    return [];
  }

  private readRunsFromOutputFiles(jobNameById: Map<string, string>): CronRunInput[] {
    const outDir = path.join(this.hermesDataDir, 'cron', 'output');
    if (!fs.existsSync(outDir)) return [];

    const results: CronRunInput[] = [];
    try {
      const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.md'));
      for (const file of files) {
        const full = path.join(outDir, file);
        const stat = fs.statSync(full);
        const content = fs.readFileSync(full, 'utf-8');
        const base = path.basename(file, '.md');
        const jobId = base.split('_')[0] || base;
        results.push({
          runId: `file_${base}`,
          jobId,
          jobName: jobNameById.get(jobId) ?? jobId,
          startedAt: stat.mtime.toISOString(),
          endedAt: stat.mtime.toISOString(),
          status: 'success',
          summaryPreview: this.summarizeMarkdown(content),
          outputMarkdown: content,
        });
      }
    } catch {
      // ignore unreadable output dir
    }
    return results;
  }
}
