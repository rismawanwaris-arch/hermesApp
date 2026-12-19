import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { EventBus } from '../events/event-bus.js';
import type { CronSyncService } from '../hermes/sync-service.js';
import type { HermesAdapter } from '../hermes/types.js';
import type { CronCacheRepo } from '../services/cron-cache-repo.js';
import { createClientAuthHook } from './auth.js';

export interface CronRouteDeps {
  appAccessToken: string;
  adapter: HermesAdapter;
  syncService: CronSyncService;
  cronCache: CronCacheRepo;
  eventBus: EventBus;
}

const PatchRunSchema = z.object({
  isRead: z.boolean().optional(),
  isPinned: z.boolean().optional(),
});

export function registerCronRoutes(app: FastifyInstance, deps: CronRouteDeps): void {
  const auth = createClientAuthHook(deps.appAccessToken);

  app.get('/api/crons', { preHandler: auth }, async () => {
    await deps.syncService.syncNow().catch(() => {});
    return deps.adapter.listCrons();
  });

  app.get('/api/crons/:jobId/runs', { preHandler: auth }, async (request) => {
    await deps.syncService.syncNow().catch(() => {});
    const { jobId } = request.params as { jobId: string };
    const { unreadOnly, limit } = request.query as { unreadOnly?: string; limit?: string };
    return deps.cronCache.listRuns(jobId === 'all' ? undefined : jobId, {
      unreadOnly: unreadOnly === 'true',
      limit: limit ? Number(limit) : undefined,
    });
  });

  app.get('/api/crons/runs', { preHandler: auth }, async (request) => {
    await deps.syncService.syncNow().catch(() => {});
    const { jobId, unreadOnly, limit } = request.query as {
      jobId?: string;
      unreadOnly?: string;
      limit?: string;
    };
    return deps.cronCache.listRuns(jobId, {
      unreadOnly: unreadOnly === 'true',
      limit: limit ? Number(limit) : undefined,
    });
  });

  app.get('/api/crons/runs/:runId', { preHandler: auth }, async (request, reply) => {
    const { runId } = request.params as { runId: string };
    const run = deps.cronCache.getRun(runId);
    if (!run) {
      return reply.code(404).send({ error: 'Cron run not found' });
    }
    return run;
  });

  app.patch('/api/crons/runs/:runId', { preHandler: auth }, async (request, reply) => {
    const { runId } = request.params as { runId: string };
    const patch = PatchRunSchema.parse(request.body ?? {});
    const updated = deps.cronCache.updateRunState(runId, patch);
    if (!updated) {
      return reply.code(404).send({ error: 'Cron run not found' });
    }
    deps.eventBus.emit({ type: 'cron_updated' });
    return updated;
  });

  app.post('/api/crons/:jobId/run', { preHandler: auth }, async (request, reply) => {
    const { jobId } = request.params as { jobId: string };
    const result = await deps.adapter.triggerCronRun(jobId);
    if (!result.supported) {
      return reply.code(501).send(result);
    }
    await deps.syncService.syncNow().catch(() => {});
    return result;
  });
}
