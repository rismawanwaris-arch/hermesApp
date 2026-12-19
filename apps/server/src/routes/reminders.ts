import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { CreateReminderInputSchema, UpdateReminderInputSchema } from '@hermes-hub/shared';
import type { EventBus } from '../events/event-bus.js';
import { ReminderNotFoundError, type ReminderService } from '../services/reminder-service.js';
import { createClientAuthHook } from './auth.js';

const SnoozeBodySchema = z.object({
  untilIso: z.string().datetime(),
});

export function registerReminderRoutes(
  app: FastifyInstance,
  deps: { appAccessToken: string; reminders: ReminderService; eventBus: EventBus },
): void {
  const auth = createClientAuthHook(deps.appAccessToken);

  app.get('/api/reminders', { preHandler: auth }, async (request) => {
    const { status } = request.query as { status?: 'active' | 'snoozed' | 'done' };
    return deps.reminders.list({ status });
  });

  app.post('/api/reminders', { preHandler: auth }, async (request, reply) => {
    const parsed = CreateReminderInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.issues });
    }
    const created = deps.reminders.create(parsed.data);
    deps.eventBus.emit({ type: 'reminder_updated', id: created.id });
    return reply.code(201).send(created);
  });

  app.patch('/api/reminders/:id', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = UpdateReminderInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.issues });
    }
    try {
      const updated = deps.reminders.update(id, parsed.data);
      deps.eventBus.emit({ type: 'reminder_updated', id });
      return updated;
    } catch (err) {
      if (err instanceof ReminderNotFoundError) {
        return reply.code(404).send({ error: err.message });
      }
      throw err;
    }
  });

  app.delete('/api/reminders/:id', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const deleted = deps.reminders.delete(id);
    if (!deleted) {
      return reply.code(404).send({ error: 'Reminder not found' });
    }
    deps.eventBus.emit({ type: 'reminder_updated', id });
    return { ok: true };
  });

  app.post('/api/reminders/:id/snooze', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = SnoozeBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.issues });
    }
    const idempotencyKey = request.headers['x-idempotency-key'] as string | undefined;
    try {
      const updated = deps.reminders.snooze(id, parsed.data.untilIso, idempotencyKey);
      deps.eventBus.emit({ type: 'reminder_updated', id });
      return updated;
    } catch (err) {
      if (err instanceof ReminderNotFoundError) {
        return reply.code(404).send({ error: err.message });
      }
      throw err;
    }
  });

  app.post('/api/reminders/:id/complete', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const idempotencyKey = request.headers['x-idempotency-key'] as string | undefined;
    try {
      const updated = deps.reminders.complete(id, idempotencyKey);
      deps.eventBus.emit({ type: 'reminder_updated', id });
      return updated;
    } catch (err) {
      if (err instanceof ReminderNotFoundError) {
        return reply.code(404).send({ error: err.message });
      }
      throw err;
    }
  });
}
