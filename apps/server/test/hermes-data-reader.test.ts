import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it, afterEach } from 'vitest';
import { HermesDataReader } from '../src/hermes/data-reader.js';
import { MockHermesAdapter } from '../src/hermes/mock-adapter.js';

describe('HermesDataReader (WAL-safe & schema-tolerant)', () => {
  const dirs: string[] = [];
  const mkTmp = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-test-'));
    dirs.push(d);
    return d;
  };
  afterEach(() => {
    for (const d of dirs) {
      fs.chmodSync(d, 0o755);
      fs.rmSync(d, { recursive: true, force: true });
    }
    dirs.length = 0;
  });

  it('reads WAL-mode state.db via temp snapshot even when source directory is read-only', async () => {
    const src = mkTmp();
    const cronDir = path.join(src, 'cron');
    fs.mkdirSync(cronDir, { recursive: true });
    fs.writeFileSync(
      path.join(cronDir, 'jobs.json'),
      JSON.stringify({
        jobs: [{ id: 'daily1', name: 'Cron Laporan Harian', schedule: '0 7 * * *', state: 'scheduled' }],
      }),
    );

    const dbPath = path.join(src, 'state.db');
    const db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.exec(`
      CREATE TABLE sessions (id TEXT PRIMARY KEY, started_at TEXT, ended_at TEXT);
      CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, content TEXT, created_at TEXT);
      INSERT INTO sessions VALUES ('cron_daily1_1766016000', '2026-12-18T00:00:00Z', '2026-12-18T00:00:22Z');
      INSERT INTO messages (session_id, role, content, created_at)
      VALUES ('cron_daily1_1766016000', 'assistant', '## Laporan Harian\nSemua container ZimaOS sehat.', '2026-12-18T00:00:20Z');
    `);
    fs.chmodSync(src, 0o555);

    const reader = new HermesDataReader(src);
    const jobs = await reader.readJobs();
    const runs = await reader.readCronRuns();
    db.close();

    expect(jobs).toHaveLength(1);
    expect(jobs[0].name).toBe('Cron Laporan Harian');
    expect(runs).toHaveLength(1);
    expect(runs[0].jobId).toBe('daily1');
    expect(runs[0].outputMarkdown).toContain('Semua container ZimaOS sehat');
  });

  it('normalizes top-level array jobs.json with omitted optional fields', async () => {
    const src = mkTmp();
    fs.mkdirSync(path.join(src, 'cron'), { recursive: true });
    fs.writeFileSync(
      path.join(src, 'cron', 'jobs.json'),
      JSON.stringify([{ id: 'j2', name: 'Cek Server', schedule: '0 */6 * * *' }]),
    );
    const reader = new HermesDataReader(src);
    const jobs = await reader.readJobs();
    expect(jobs[0]).toMatchObject({ id: 'j2', name: 'Cek Server', state: 'scheduled' });
  });

  it('provides realistic mock crons, runs, and streaming chat in MockHermesAdapter', async () => {
    const mock = new MockHermesAdapter();
    expect((await mock.listCrons()).length).toBeGreaterThanOrEqual(3);
    expect((await mock.readCronRuns()).length).toBeGreaterThanOrEqual(2);
    const chunks: string[] = [];
    for await (const c of mock.streamChat([{ role: 'user', content: 'halo' }], new AbortController().signal)) {
      chunks.push(c);
    }
    expect(chunks.join('')).toContain('Hermes');
  });
});
