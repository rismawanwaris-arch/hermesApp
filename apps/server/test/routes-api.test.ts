import { describe, expect, it, afterEach } from 'vitest';
import { buildApp } from '../src/app.js';

describe('Fastify REST API & security boundaries', () => {
  const apps: Array<Awaited<ReturnType<typeof buildApp>>> = [];
  const createTestApp = async (overrides = {}) => {
    const app = await buildApp({
      dbPath: ':memory:',
      hermesMode: 'mock',
      appAccessToken: 'client-secret-123',
      mcpInternalToken: 'mcp-secret-999',
      hermesApiKey: 'hermes-upstream-top-secret',
      timeZone: 'Asia/Jakarta',
      ...overrides,
    });
    apps.push(app);
    return app;
  };
  afterEach(async () => {
    while (apps.length) await apps.pop()!.close();
  });

  it('rejects /api/* with missing token or MCP_INTERNAL_TOKEN and never leaks HERMES_API_KEY', async () => {
    const app = await createTestApp();
    expect((await app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(401);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/health',
          headers: { authorization: 'Bearer mcp-secret-999' },
        })
      ).statusCode,
    ).toBe(401);

    const ok = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { authorization: 'Bearer client-secret-123' },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).not.toContain('hermes-upstream-top-secret');
    expect(ok.body).not.toContain('mcp-secret-999');
  });

  it('handles X-Idempotency-Key safely on jobdesk toggle replay', async () => {
    const app = await createTestApp();
    const auth = { authorization: 'Bearer client-secret-123' };
    const created = await app.inject({
      method: 'POST',
      url: '/api/jobdesks',
      headers: auth,
      payload: { title: 'Bersihkan log ZimaOS', priority: 'high' },
    });
    const id = created.json().id;

    const r1 = await app.inject({
      method: 'POST',
      url: `/api/jobdesks/${id}/toggle`,
      headers: { ...auth, 'x-idempotency-key': 'offline-key-42' },
    });
    const r2 = await app.inject({
      method: 'POST',
      url: `/api/jobdesks/${id}/toggle`,
      headers: { ...auth, 'x-idempotency-key': 'offline-key-42' },
    });
    expect(r1.json().status).toBe('done');
    expect(r2.json().status).toBe('done');
  });

  it('returns Today Hub aggregate and structured 501 fallback when manual cron trigger unsupported', async () => {
    const app = await createTestApp({ mockTriggerSupported: false });
    const auth = { authorization: 'Bearer client-secret-123' };
    const today = await app.inject({ method: 'GET', url: '/api/today', headers: auth });
    expect(today.statusCode).toBe(200);
    expect(today.json()).toHaveProperty('latestCronRun');
    expect(today.json()).toHaveProperty('stats');

    const runRes = await app.inject({ method: 'POST', url: '/api/crons/daily-report/run', headers: auth });
    expect(runRes.statusCode).toBe(501);
    expect(runRes.json()).toMatchObject({ supported: false });
    expect(runRes.json().fallbackPrompt).toContain('daily-report');
  });
});
