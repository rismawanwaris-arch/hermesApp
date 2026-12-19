import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import type Database from 'better-sqlite3';
import { openAppDatabase } from './db/database.js';
import { EventBus } from './events/event-bus.js';
import { HermesDataReader } from './hermes/data-reader.js';
import { LiveHermesAdapter } from './hermes/http-client.js';
import { MockHermesAdapter } from './hermes/mock-adapter.js';
import { CronSyncService } from './hermes/sync-service.js';
import type { HermesAdapter } from './hermes/types.js';
import { registerChatRoutes } from './routes/chat.js';
import { registerCronRoutes } from './routes/crons.js';
import { registerEventRoutes } from './routes/events.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerJobdeskRoutes } from './routes/jobdesks.js';
import { registerMcpRoutes } from './routes/mcp.js';
import { registerReminderRoutes } from './routes/reminders.js';
import { registerTodayRoutes } from './routes/today.js';
import { ChatRepo } from './services/chat-repo.js';
import { CronCacheRepo } from './services/cron-cache-repo.js';
import { IdempotencyStore } from './services/idempotency.js';
import { JobdeskService } from './services/jobdesk-service.js';
import { ReminderService } from './services/reminder-service.js';

export interface BuildAppOptions {
  dbPath: string;
  hermesMode: 'live' | 'mock';
  hermesApiUrl?: string;
  hermesApiKey?: string;
  hermesDataDir?: string;
  appAccessToken: string;
  mcpInternalToken: string;
  timeZone?: string;
  cronSyncIntervalMs?: number;
  outboundWebhookUrl?: string;
  webDistDir?: string;
  mockTriggerSupported?: boolean;
  mockChunkDelayMs?: number;
  onMockStreamAbort?: () => void;
}

export interface AppServices {
  db: Database.Database;
  jobdesks: JobdeskService;
  reminders: ReminderService;
  cronCache: CronCacheRepo;
  chatRepo: ChatRepo;
  syncService: CronSyncService;
}

declare module 'fastify' {
  interface FastifyInstance {
    services: AppServices;
    eventBus: EventBus;
    adapter: HermesAdapter;
  }
}

export async function buildApp(opts: BuildAppOptions): Promise<FastifyInstance> {
  const timeZone = opts.timeZone || 'Asia/Jakarta';
  const db = openAppDatabase(opts.dbPath);
  const idem = new IdempotencyStore(db);
  const jobdesks = new JobdeskService(db, idem, timeZone);
  const reminders = new ReminderService(db, idem, timeZone);
  const cronCache = new CronCacheRepo(db, timeZone);
  const chatRepo = new ChatRepo(db);
  const eventBus = new EventBus();

  const reader = new HermesDataReader(opts.hermesDataDir || '/hermes-data');
  const adapter: HermesAdapter =
    opts.hermesMode === 'live'
      ? new LiveHermesAdapter({
          apiUrl: opts.hermesApiUrl || 'http://hermes-agent:8642',
          apiKey: opts.hermesApiKey || '',
          reader,
        })
      : new MockHermesAdapter({
          triggerSupported: opts.mockTriggerSupported,
          chunkDelayMs: opts.mockChunkDelayMs,
          onStreamAbort: opts.onMockStreamAbort,
        });

  const syncService = new CronSyncService(adapter, cronCache, eventBus, opts.outboundWebhookUrl);

  const app = Fastify({ logger: false });
  await app.register(cors, {
    origin: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key', 'Accept'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.decorate('services', {
    db,
    jobdesks,
    reminders,
    cronCache,
    chatRepo,
    syncService,
  });
  app.decorate('eventBus', eventBus);
  app.decorate('adapter', adapter);

  registerHealthRoutes(app, {
    db,
    adapter,
    mode: opts.hermesMode,
    timeZone,
    appAccessToken: opts.appAccessToken,
  });

  registerEventRoutes(app, {
    eventBus,
    appAccessToken: opts.appAccessToken,
  });

  registerTodayRoutes(app, {
    appAccessToken: opts.appAccessToken,
    timeZone,
    syncService,
    cronCache,
    jobdesks,
    reminders,
  });

  registerCronRoutes(app, {
    appAccessToken: opts.appAccessToken,
    adapter,
    syncService,
    cronCache,
    eventBus,
  });

  registerJobdeskRoutes(app, {
    appAccessToken: opts.appAccessToken,
    jobdesks,
    eventBus,
  });

  registerReminderRoutes(app, {
    appAccessToken: opts.appAccessToken,
    reminders,
    eventBus,
  });

  registerChatRoutes(app, {
    appAccessToken: opts.appAccessToken,
    chatRepo,
    adapter,
  });

  registerMcpRoutes(app, {
    mcpInternalToken: opts.mcpInternalToken,
    db,
    jobdesks,
    reminders,
    cronCache,
    eventBus,
    timeZone,
  });

  if (opts.webDistDir && fs.existsSync(opts.webDistDir)) {
    await app.register(fastifyStatic, {
      root: opts.webDistDir,
      prefix: '/',
      wildcard: false,
    });

    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/') || request.url.startsWith('/mcp')) {
        return reply.code(404).send({ error: 'Not found' });
      }
      return reply.sendFile('index.html', opts.webDistDir!);
    });
  }

  app.addHook('onClose', async () => {
    syncService.stop();
    db.close();
  });

  return app;
}
