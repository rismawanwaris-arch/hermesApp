import { timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function extractBearer(request: FastifyRequest): string | null {
  const auth = request.headers.authorization;
  if (!auth) return null;
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return match ? match[1] : null;
}

export function createClientAuthHook(expectedToken: string) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const token = extractBearer(request);
    if (!token || !safeEquals(token, expectedToken)) {
      reply.code(401).send({ error: 'Unauthorized' });
    }
  };
}

export function createMcpAuthHook(expectedToken: string) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const token = extractBearer(request);
    if (!token || !safeEquals(token, expectedToken)) {
      reply.code(401).send({ error: 'Unauthorized' });
    }
  };
}
