import type { FastifyInstance } from 'fastify';
import { getDateKeyInTimezone } from '@hermes-hub/shared';
import type { CronSyncService } from '../hermes/sync-service.js';
import type { CronCacheRepo } from '../services/cron-cache-repo.js';
import type { JobdeskService } from '../services/jobdesk-service.js';
import type { ReminderService } from '../services/reminder-service.js';
import { createClientAuthHook } from './auth.js';

export interface TodayRouteDeps {
  appAccessToken: string;
  timeZone: string;
  syncService: CronSyncService;
  cronCache: CronCacheRepo;
  jobdesks: JobdeskService;
  reminders: ReminderService;
}

export function registerTodayRoutes(app: FastifyInstance, deps: TodayRouteDeps): void {
  app.get(
    '/api/today',
    { preHandler: createClientAuthHook(deps.appAccessToken) },
    async () => {
      await deps.syncService.syncNow().catch(() => {});

      const now = new Date();
      const dateKey = getDateKeyInTimezone(now, deps.timeZone);
      const cronStats = deps.cronCache.getTodayStats(dateKey);
      const latestCronRun = deps.cronCache.getLatestRun();
      const jobdesks = deps.jobdesks.list({ scope: 'today' }, now);
      const reminders = deps.reminders.list().filter((r) => r.status !== 'done');

      return {
        dateKey,
        stats: {
          cronsDoneToday: cronStats.done,
          cronsTotalToday: cronStats.total,
          cronsFailedToday: cronStats.failed,
          jobdesksDone: jobdesks.filter((j) => j.doneToday).length,
          jobdesksTotal: jobdesks.length,
          remindersActive: reminders.length,
        },
        latestCronRun,
        jobdesks,
        upcomingReminders: reminders.slice(0, 5),
      };
    },
  );
}
