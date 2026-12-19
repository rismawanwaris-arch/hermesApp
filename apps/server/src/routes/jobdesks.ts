import type { FastifyInstance } from 'fastify';
import { CreateJobdeskInputSchema, UpdateJobdeskInputSchema } from '@hermes-hub/shared';
import type { EventBus } from '../events/event-bus.js';
import { JobdeskNotFoundError, type JobdeskService } from '../services/jobdesk-service.js';
import { createClientAuthHook } from './auth.js';

export function registerJobdeskRoutes(
  app: FastifyInstance,
  deps: { appAccessToken: string; jobdesks: JobdeskService; eventBus: EventBus },
): void {
  const auth = createClientAuthHook(deps.appAccessToken);

  app.get('/api/jobdesks', { preHandler: auth }, async (request) => {
    const { scope, status } = request.query as {
      scope?: 'today' | 'all' | 'done';
      status?: 'active' | 'done' | 'archived';
    };
    return deps.jobdesks.list({ scope, status });
  });

  app.post('/api/jobdesks', { preHandler: auth }, async (request, reply) => {
    const parsed = CreateJobdeskInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.issues });
    }
    const created = deps.jobdesks.create(parsed.data);
    deps.eventBus.emit({ type: 'jobdesk_updated', id: created.id });
    return reply.code(201).send(created);
  });

  app.patch('/api/jobdesks/:id', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = UpdateJobdeskInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.issues });
    }
    try {
      const updated = deps.jobdesks.update(id, parsed.data);
      deps.eventBus.emit({ type: 'jobdesk_updated', id });
      return updated;
    } catch (err) {
      if (err instanceof JobdeskNotFoundError) {
        return reply.code(404).send({ error: err.message });
      }
      throw err;
    }
  });

  app.delete('/api/jobdesks/:id', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const deleted = deps.jobdesks.delete(id);
    if (!deleted) {
      return reply.code(404).send({ error: 'Jobdesk not found' });
    }
    deps.eventBus.emit({ type: 'jobdesk_updated', id });
    return { ok: true };
  });

  app.post('/api/jobdesks/:id/toggle', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const idempotencyKey = request.headers['x-idempotency-key'] as string | undefined;
    try {
      const updated = deps.jobdesks.toggle(id, { idempotencyKey });
      deps.eventBus.emit({ type: 'jobdesk_updated', id });
      return updated;
    } catch (err) {
      if (err instanceof JobdeskNotFoundError) {
        return reply.code(404).send({ error: err.message });
      }
      throw err;
    }
  });
}
