import type { FastifyInstance } from 'fastify';
import type { EventBus } from '../events/event-bus.js';
import { createClientAuthHook } from './auth.js';

export function registerEventRoutes(
  app: FastifyInstance,
  deps: { eventBus: EventBus; appAccessToken: string },
): void {
  app.get(
    '/api/events',
    { preHandler: createClientAuthHook(deps.appAccessToken) },
    async (request, reply) => {
      reply.hijack();
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      reply.raw.write(': connected\n\n');

      const unsub = deps.eventBus.subscribe((event) => {
        if (reply.raw.writableEnded) return;
        reply.raw.write(`event: message\ndata: ${JSON.stringify(event)}\n\n`);
      });

      const heartbeat = setInterval(() => {
        if (reply.raw.writableEnded) return;
        reply.raw.write(': ping\n\n');
      }, 25000);
      heartbeat.unref?.();

      const cleanup = () => {
        clearInterval(heartbeat);
        unsub();
        if (!reply.raw.writableEnded) {
          reply.raw.end();
        }
      };

      request.raw.on('close', cleanup);
      reply.raw.on('close', cleanup);
    },
  );
}
