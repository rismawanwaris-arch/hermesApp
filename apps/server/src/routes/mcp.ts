import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { FastifyInstance } from 'fastify';
import { createHermesMcpServer, type McpDeps } from '../mcp/mcp-server.js';
import { createMcpAuthHook } from './auth.js';

export function registerMcpRoutes(
  app: FastifyInstance,
  deps: McpDeps & { mcpInternalToken: string },
): void {
  const auth = createMcpAuthHook(deps.mcpInternalToken);

  app.post('/mcp', { preHandler: auth }, async (request, reply) => {
    const server = createHermesMcpServer(deps);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    reply.hijack();
    reply.raw.on('close', () => {
      void transport.close();
      void server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(request.raw, reply.raw, request.body);
  });
}
