import type { CronJob } from '@hermes-hub/shared';
import type { CronRunInput } from '../services/cron-cache-repo.js';
import type { HermesDataReader } from './data-reader.js';
import type {
  HermesAdapter,
  HermesHealthProbe,
  HermesVolumeProbe,
  TriggerCronResult,
} from './types.js';

export interface LiveHermesAdapterOptions {
  apiUrl: string;
  apiKey: string;
  reader: HermesDataReader;
}

export class LiveHermesAdapter implements HermesAdapter {
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly reader: HermesDataReader;

  constructor(opts: LiveHermesAdapterOptions) {
    this.apiUrl = opts.apiUrl.replace(/\/+$/, '');
    this.apiKey = opts.apiKey;
    this.reader = opts.reader;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { 'content-type': 'application/json' };
    if (this.apiKey) {
      h.authorization = `Bearer ${this.apiKey}`;
    }
    return h;
  }

  async checkHealth(): Promise<HermesHealthProbe> {
    const start = Date.now();
    try {
      const res = await fetch(`${this.apiUrl}/health`, {
        headers: this.headers(),
        signal: AbortSignal.timeout(4000),
      });
      return {
        reachable: res.ok,
        latencyMs: Date.now() - start,
        error: res.ok ? null : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        reachable: false,
        latencyMs: null,
        error: err instanceof Error ? err.message : 'Unreachable',
      };
    }
  }

  async checkVolume(): Promise<HermesVolumeProbe> {
    try {
      const jobs = await this.reader.readJobs();
      return { readable: true, jobsCount: jobs.length, error: null };
    } catch (err) {
      return {
        readable: false,
        jobsCount: 0,
        error: err instanceof Error ? err.message : 'Read error',
      };
    }
  }

  async listCrons(): Promise<CronJob[]> {
    return this.reader.readJobs();
  }

  async readCronRuns(): Promise<CronRunInput[]> {
    return this.reader.readCronRuns();
  }

  async triggerCronRun(jobId: string): Promise<TriggerCronResult> {
    try {
      const res = await fetch(`${this.apiUrl}/api/jobs/${encodeURIComponent(jobId)}/run`, {
        method: 'POST',
        headers: this.headers(),
        signal: AbortSignal.timeout(8000),
      });

      if (res.status === 404 || res.status === 405 || res.status === 501) {
        return {
          supported: false,
          reason: `Endpoint trigger manual belum tersedia di Hermes (${res.status}).`,
          fallbackPrompt: `Tolong jalankan tugas cron "${jobId}" sekarang dan laporkan hasilnya.`,
        };
      }

      if (!res.ok) {
        return {
          supported: false,
          reason: `Hermes mengembalikan HTTP ${res.status}.`,
          fallbackPrompt: `Tolong jalankan tugas cron "${jobId}" sekarang dan laporkan hasilnya.`,
        };
      }

      return { supported: true, message: `Cron ${jobId} berhasil dipicu.` };
    } catch (err) {
      return {
        supported: false,
        reason: err instanceof Error ? err.message : 'Gagal menghubungi Hermes.',
        fallbackPrompt: `Tolong jalankan tugas cron "${jobId}" sekarang dan laporkan hasilnya.`,
      };
    }
  }

  async *streamChat(
    messages: Array<{ role: string; content: string }>,
    signal: AbortSignal,
  ): AsyncGenerator<string> {
    const res = await fetch(`${this.apiUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        model: 'hermes-agent',
        stream: true,
        messages,
      }),
      signal,
    });

    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '');
      throw new Error(`Hermes chat error (${res.status}): ${text || res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') return;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) yield delta;
          } catch {
            // ignore non-JSON keepalive lines
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}
