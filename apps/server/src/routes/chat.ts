import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ChatContextSchema } from '@hermes-hub/shared';
import type { HermesAdapter } from '../hermes/types.js';
import type { ChatRepo } from '../services/chat-repo.js';
import { createClientAuthHook } from './auth.js';

const CreateThreadSchema = z.object({
  title: z.string().trim().min(1).optional(),
});

const StreamBodySchema = z.object({
  content: z.string().trim().min(1),
  context: ChatContextSchema.nullable().optional(),
});

export interface ChatRouteDeps {
  appAccessToken: string;
  chatRepo: ChatRepo;
  adapter: HermesAdapter;
}

export function registerChatRoutes(app: FastifyInstance, deps: ChatRouteDeps): void {
  const auth = createClientAuthHook(deps.appAccessToken);

  app.get('/api/chat/threads', { preHandler: auth }, async () => {
    const threads = deps.chatRepo.listThreads();
    if (threads.length === 0) {
      return [deps.chatRepo.ensureDefaultThread()];
    }
    return threads;
  });

  app.post('/api/chat/threads', { preHandler: auth }, async (request, reply) => {
    const parsed = CreateThreadSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid payload' });
    }
    const thread = deps.chatRepo.createThread(parsed.data.title);
    return reply.code(201).send(thread);
  });

  app.delete('/api/chat/threads/:id', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const deleted = deps.chatRepo.deleteThread(id);
    if (!deleted) {
      return reply.code(404).send({ error: 'Thread not found' });
    }
    return { ok: true };
  });

  app.get('/api/chat/threads/:id/messages', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const thread = deps.chatRepo.getThread(id);
    if (!thread) {
      return reply.code(404).send({ error: 'Thread not found' });
    }
    return deps.chatRepo.listMessages(id);
  });

  app.post('/api/chat/threads/:id/stream', { preHandler: auth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const thread = deps.chatRepo.getThread(id);
    if (!thread) {
      return reply.code(404).send({ error: 'Thread not found' });
    }

    const parsed = StreamBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.issues });
    }

    const { content, context } = parsed.data;
    const userMsg = deps.chatRepo.appendMessage(id, {
      role: 'user',
      content,
      context: context ?? null,
    });

    const history = deps.chatRepo.listMessages(id, 20);
    const promptMessages: Array<{ role: string; content: string }> = [
      {
        role: 'system',
        content:
          'Kamu adalah Hermes, asisten pribadi di ZimaOS. Jawab dengan ringkas, akurat, dan gunakan bahasa Indonesia kecuali diminta lain.',
      },
      ...history.map((m) => {
        if (m.context && m.id === userMsg.id) {
          return {
            role: m.role,
            content: `[Konteks ${m.context.type}: ${m.context.title} — ${m.context.excerpt}]\n\n${m.content}`,
          };
        }
        return { role: m.role, content: m.content };
      }),
    ];

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const ac = new AbortController();
    const onClose = () => {
      ac.abort();
    };
    request.raw.on('close', onClose);
    reply.raw.on('close', onClose);

    let accumulated = '';
    try {
      for await (const delta of deps.adapter.streamChat(promptMessages, ac.signal)) {
        if (ac.signal.aborted || reply.raw.writableEnded) break;
        accumulated += delta;
        reply.raw.write(`event: chunk\ndata: ${JSON.stringify({ delta })}\n\n`);
      }

      if (!ac.signal.aborted && !reply.raw.writableEnded) {
        const assistantMsg = deps.chatRepo.appendMessage(id, {
          role: 'assistant',
          content: accumulated || '(Tidak ada respons)',
        });
        reply.raw.write(`event: done\ndata: ${JSON.stringify({ message: assistantMsg })}\n\n`);
      }
    } catch (err) {
      if (!ac.signal.aborted && !reply.raw.writableEnded) {
        const msg = err instanceof Error ? err.message : 'Streaming failed';
        reply.raw.write(`event: error\ndata: ${JSON.stringify({ error: msg })}\n\n`);
      }
    } finally {
      request.raw.off('close', onClose);
      reply.raw.off('close', onClose);
      if (!reply.raw.writableEnded) {
        reply.raw.end();
      }
    }
  });
}
