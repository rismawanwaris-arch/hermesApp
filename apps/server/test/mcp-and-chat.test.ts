import { describe, expect, it, afterEach } from 'vitest';
import { buildApp } from '../src/app.js';
import type { LiveEvent } from '@hermes-hub/shared';

describe('MCP Server (/mcp) & Chat Streaming (/api/chat)', () => {
  const apps: Array<Awaited<ReturnType<typeof buildApp>>> = [];
  afterEach(async () => {
    while (apps.length) await apps.pop()!.close();
  });

  it('rejects /mcp with client APP_ACCESS_TOKEN and allows MCP_INTERNAL_TOKEN to create jobdesk + emit live event', async () => {
    const app = await buildApp({
      dbPath: ':memory:',
      hermesMode: 'mock',
      appAccessToken: 'client-tok',
      mcpInternalToken: 'mcp-tok',
      hermesApiKey: 'hermes-key',
      timeZone: 'Asia/Jakarta',
    });
    apps.push(app);

    const events: LiveEvent[] = [];
    const unsub = app.eventBus.subscribe((e) => events.push(e));

    const bad = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: { authorization: 'Bearer client-tok', accept: 'application/json, text/event-stream' },
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    });
    expect(bad.statusCode).toBe(401);

    const callRes = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer mcp-tok',
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      payload: {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'create_jobdesk',
          arguments: { title: 'Bersihkan log container ZimaOS', priority: 'high' },
        },
      },
    });
    unsub();

    expect(callRes.statusCode).toBe(200);
    expect(callRes.body).toContain('Bersihkan log container ZimaOS');
    expect(app.services.jobdesks.list({ scope: 'today' }).some((j) => j.source === 'hermes')).toBe(true);
    expect(events.some((e) => e.type === 'mcp_mutation' && e.entity === 'jobdesk')).toBe(true);
  });

  it('streams chat replies via SSE, persists messages, and aborts upstream stream on mid-stream client disconnect', async () => {
    let aborted = false;
    const app = await buildApp({
      dbPath: ':memory:',
      hermesMode: 'mock',
      appAccessToken: 'client-tok',
      mcpInternalToken: 'mcp-tok',
      hermesApiKey: 'hermes-key',
      timeZone: 'Asia/Jakarta',
      mockChunkDelayMs: 60,
      onMockStreamAbort: () => {
        aborted = true;
      },
    });
    apps.push(app);
    const auth = { authorization: 'Bearer client-tok' };

    const thread = (
      await app.inject({ method: 'POST', url: '/api/chat/threads', headers: auth, payload: { title: 'Utama' } })
    ).json();
    const streamRes = await app.inject({
      method: 'POST',
      url: `/api/chat/threads/${thread.id}/stream`,
      headers: auth,
      payload: {
        content: 'Ringkas laporan pagi',
        context: { type: 'cron_run', refId: 'run-1', title: 'Cron Laporan Harian', excerpt: 'Disk 78%' },
      },
    });
    expect(streamRes.statusCode).toBe(200);
    expect(streamRes.headers['content-type']).toContain('text/event-stream');
    expect(streamRes.body).toContain('event: done');

    const msgs = (
      await app.inject({ method: 'GET', url: `/api/chat/threads/${thread.id}/messages`, headers: auth })
    ).json();
    expect(msgs).toHaveLength(2);

    // Real TCP disconnect test: abort mid-stream and assert upstream AbortSignal fires
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    const ac = new AbortController();
    const reqPromise = fetch(`${address}/api/chat/threads/${thread.id}/stream`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'Pesan panjang yang akan diputus' }),
      signal: ac.signal,
    }).catch(() => null);
    await new Promise((r) => setTimeout(r, 80));
    ac.abort();
    await reqPromise;
    await new Promise((r) => setTimeout(r, 80));
    expect(aborted).toBe(true);
  });
});
