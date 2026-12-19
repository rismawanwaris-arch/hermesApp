import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { getDateKeyInTimezone } from '@hermes-hub/shared';
import type { EventBus } from '../events/event-bus.js';
import type { CronCacheRepo } from '../services/cron-cache-repo.js';
import type { JobdeskService } from '../services/jobdesk-service.js';
import type { ReminderService } from '../services/reminder-service.js';

export interface McpDeps {
  db: Database.Database;
  jobdesks: JobdeskService;
  reminders: ReminderService;
  cronCache: CronCacheRepo;
  eventBus: EventBus;
  timeZone: string;
}

function touchMcpCall(db: Database.Database): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_config (key, value, updated_at) VALUES ('last_mcp_call_at', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(now, now);
}

function jsonText(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function createHermesMcpServer(deps: McpDeps): McpServer {
  const server = new McpServer({
    name: 'hermes-hub',
    version: '1.0.0',
  });

  server.tool('get_today_overview', 'Ambil ringkasan hari ini (jobdesk, reminder, dan laporan cron terbaru)', {}, async () => {
    touchMcpCall(deps.db);
    const now = new Date();
    const dateKey = getDateKeyInTimezone(now, deps.timeZone);
    const jobdesks = deps.jobdesks.list({ scope: 'today' }, now);
    const reminders = deps.reminders.list().filter((r) => r.status !== 'done');
    const latestCronRun = deps.cronCache.getLatestRun();
    return jsonText({ dateKey, jobdesks, reminders, latestCronRun });
  });

  server.tool(
    'list_jobdesks',
    'Daftar jobdesk aktif/hari ini/selesai',
    { scope: z.enum(['today', 'all', 'done']).optional() },
    async ({ scope }) => {
      touchMcpCall(deps.db);
      return jsonText(deps.jobdesks.list({ scope: scope ?? 'today' }));
    },
  );

  server.tool(
    'create_jobdesk',
    'Buat jobdesk baru atas nama Hermes',
    {
      title: z.string().min(1),
      notes: z.string().optional(),
      priority: z.enum(['low', 'normal', 'high']).optional(),
      isRecurringDaily: z.boolean().optional(),
      dueDate: z.string().optional(),
    },
    async (args) => {
      touchMcpCall(deps.db);
      const created = deps.jobdesks.create({
        title: args.title,
        notes: args.notes ?? null,
        priority: args.priority ?? 'normal',
        isRecurringDaily: args.isRecurringDaily ?? false,
        dueDate: args.dueDate ?? null,
        source: 'hermes',
      });
      deps.eventBus.emit({
        type: 'mcp_mutation',
        entity: 'jobdesk',
        summary: `Hermes menambah jobdesk: ${created.title}`,
        timestamp: new Date().toISOString(),
      });
      return jsonText(created);
    },
  );

  server.tool(
    'toggle_jobdesk_complete',
    'Ubah status selesai/belum pada jobdesk',
    { id: z.string().min(1) },
    async ({ id }) => {
      touchMcpCall(deps.db);
      const updated = deps.jobdesks.toggle(id);
      deps.eventBus.emit({
        type: 'mcp_mutation',
        entity: 'jobdesk',
        summary: `Hermes memperbarui status jobdesk: ${updated.title}`,
        timestamp: new Date().toISOString(),
      });
      return jsonText(updated);
    },
  );

  server.tool(
    'update_jobdesk',
    'Perbarui judul, catatan, atau prioritas jobdesk',
    {
      id: z.string().min(1),
      title: z.string().optional(),
      notes: z.string().optional(),
      priority: z.enum(['low', 'normal', 'high']).optional(),
      status: z.enum(['active', 'done', 'archived']).optional(),
    },
    async ({ id, ...patch }) => {
      touchMcpCall(deps.db);
      const updated = deps.jobdesks.update(id, patch);
      deps.eventBus.emit({
        type: 'mcp_mutation',
        entity: 'jobdesk',
        summary: `Hermes mengubah jobdesk: ${updated.title}`,
        timestamp: new Date().toISOString(),
      });
      return jsonText(updated);
    },
  );

  server.tool(
    'list_reminders',
    'Daftar pengingat aktif, tertunda, atau selesai',
    { status: z.enum(['active', 'snoozed', 'done']).optional() },
    async ({ status }) => {
      touchMcpCall(deps.db);
      return jsonText(deps.reminders.list({ status }));
    },
  );

  server.tool(
    'create_reminder',
    'Buat pengingat baru atas nama Hermes',
    {
      title: z.string().min(1),
      notes: z.string().optional(),
      remindAt: z.string().datetime(),
      repeatRule: z.enum(['none', 'daily', 'weekdays', 'weekly']).optional(),
    },
    async (args) => {
      touchMcpCall(deps.db);
      const created = deps.reminders.create({
        title: args.title,
        notes: args.notes ?? null,
        remindAt: args.remindAt,
        repeatRule: args.repeatRule ?? 'none',
        source: 'hermes',
      });
      deps.eventBus.emit({
        type: 'mcp_mutation',
        entity: 'reminder',
        summary: `Hermes membuat pengingat: ${created.title}`,
        timestamp: new Date().toISOString(),
      });
      return jsonText(created);
    },
  );

  server.tool(
    'snooze_reminder',
    'Tunda pengingat ke waktu tertentu',
    {
      id: z.string().min(1),
      untilIso: z.string().datetime(),
    },
    async ({ id, untilIso }) => {
      touchMcpCall(deps.db);
      const updated = deps.reminders.snooze(id, untilIso);
      deps.eventBus.emit({
        type: 'mcp_mutation',
        entity: 'reminder',
        summary: `Hermes menunda pengingat: ${updated.title}`,
        timestamp: new Date().toISOString(),
      });
      return jsonText(updated);
    },
  );

  server.tool(
    'complete_reminder',
    'Tandai pengingat selesai (atau jadwalkan ulang jika berulang)',
    { id: z.string().min(1) },
    async ({ id }) => {
      touchMcpCall(deps.db);
      const updated = deps.reminders.complete(id);
      deps.eventBus.emit({
        type: 'mcp_mutation',
        entity: 'reminder',
        summary: `Hermes menyelesaikan pengingat: ${updated.title}`,
        timestamp: new Date().toISOString(),
      });
      return jsonText(updated);
    },
  );

  return server;
}
