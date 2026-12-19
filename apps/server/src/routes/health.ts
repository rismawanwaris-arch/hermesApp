import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import type { HermesAdapter } from '../hermes/types.js';
import { createClientAuthHook } from './auth.js';

export interface HealthRouteDeps {
  db: Database.Database;
  adapter: HermesAdapter;
  mode: 'live' | 'mock';
  timeZone: string;
  appAccessToken: string;
}

export function registerHealthRoutes(app: FastifyInstance, deps: HealthRouteDeps): void {
  app.get('/api/health/public', async () => {
    return { ok: true, service: 'hermes-hub', time: new Date().toISOString() };
  });

  app.get(
    '/api/health',
    { preHandler: createClientAuthHook(deps.appAccessToken) },
    async () => {
      const [hermesApi, hermesVolume] = await Promise.all([
        deps.adapter.checkHealth(),
        deps.adapter.checkVolume(),
      ]);

      const mcpRow = deps.db
        .prepare("SELECT value FROM app_config WHERE key = 'last_mcp_call_at'")
        .get() as { value: string } | undefined;

      return {
        ok: hermesApi.reachable && hermesVolume.readable,
        mode: deps.mode,
        timeZone: deps.timeZone,
        hermesApi,
        hermesVolume,
        mcp: {
          lastCallAt: mcpRow?.value ?? null,
        },
        serverTime: new Date().toISOString(),
      };
    },
  );
}
