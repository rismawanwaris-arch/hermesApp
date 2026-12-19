import type {
  ChatContext,
  ChatMessage,
  ChatThread,
  CreateJobdeskInput,
  CreateReminderInput,
  CronJob,
  CronRun,
  HealthStatus,
  Jobdesk,
  LiveEvent,
  Reminder,
  TodaySummary,
  UpdateJobdeskInput,
} from '@hermes-hub/shared';
import type { ConnectionConfig } from './storage.js';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class ApiClient {
  constructor(private readonly getConnection: () => ConnectionConfig) {}

  private baseUrl(): string {
    const { serverUrl } = this.getConnection();
    return serverUrl.replace(/\/+$/, '');
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    const { accessToken } = this.getConnection();
    const h: Record<string, string> = {
      'content-type': 'application/json',
      ...extra,
    };
    if (accessToken) {
      h.authorization = `Bearer ${accessToken}`;
    }
    return h;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl()}${path}`;
    const res = await fetch(url, {
      ...init,
      headers: {
        ...this.headers(),
        ...(init.headers as Record<string, string> | undefined),
      },
    });

    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }

    if (!res.ok) {
      const msg =
        (json && typeof json === 'object' && 'error' in json
          ? String((json as { error: unknown }).error)
          : '') || `HTTP ${res.status}`;
      throw new ApiError(msg, res.status, json);
    }

    return json as T;
  }

  async publicHealth(): Promise<{ ok: boolean }> {
    return this.request('/api/health/public');
  }

  async health(): Promise<HealthStatus> {
    return this.request('/api/health');
  }

  async today(): Promise<TodaySummary> {
    return this.request('/api/today');
  }

  async listCrons(): Promise<CronJob[]> {
    return this.request('/api/crons');
  }

  async listCronRuns(jobId?: string): Promise<CronRun[]> {
    const qs = jobId ? `?jobId=${encodeURIComponent(jobId)}` : '';
    return this.request(`/api/crons/runs${qs}`);
  }

  async markCronRun(runId: string, patch: { isRead?: boolean; isPinned?: boolean }): Promise<CronRun> {
    return this.request(`/api/crons/runs/${encodeURIComponent(runId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async triggerCron(
    jobId: string,
  ): Promise<{ supported: true; message: string } | { supported: false; reason: string; fallbackPrompt: string }> {
    const url = `${this.baseUrl()}/api/crons/${encodeURIComponent(jobId)}/run`;
    const res = await fetch(url, { method: 'POST', headers: this.headers() });
    const data = await res.json();
    if (res.status === 501) {
      return data;
    }
    if (!res.ok) {
      throw new ApiError(data?.error || `HTTP ${res.status}`, res.status, data);
    }
    return data;
  }

  async listJobdesks(scope?: 'today' | 'all' | 'done'): Promise<Jobdesk[]> {
    const qs = scope ? `?scope=${scope}` : '';
    return this.request(`/api/jobdesks${qs}`);
  }

  async createJobdesk(input: CreateJobdeskInput): Promise<Jobdesk> {
    return this.request('/api/jobdesks', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateJobdesk(id: string, patch: UpdateJobdeskInput): Promise<Jobdesk> {
    return this.request(`/api/jobdesks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async deleteJobdesk(id: string): Promise<void> {
    await this.request(`/api/jobdesks/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async toggleJobdesk(id: string, idempotencyKey?: string): Promise<Jobdesk> {
    return this.request(`/api/jobdesks/${encodeURIComponent(id)}/toggle`, {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify({}),
    });
  }

  async listReminders(status?: 'active' | 'snoozed' | 'done'): Promise<Reminder[]> {
    const qs = status ? `?status=${status}` : '';
    return this.request(`/api/reminders${qs}`);
  }

  async createReminder(input: CreateReminderInput): Promise<Reminder> {
    return this.request('/api/reminders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async deleteReminder(id: string): Promise<void> {
    await this.request(`/api/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async snoozeReminder(id: string, untilIso: string, idempotencyKey?: string): Promise<Reminder> {
    return this.request(`/api/reminders/${encodeURIComponent(id)}/snooze`, {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify({ untilIso }),
    });
  }

  async completeReminder(id: string, idempotencyKey?: string): Promise<Reminder> {
    return this.request(`/api/reminders/${encodeURIComponent(id)}/complete`, {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify({}),
    });
  }

  async listThreads(): Promise<ChatThread[]> {
    return this.request('/api/chat/threads');
  }

  async createThread(title?: string): Promise<ChatThread> {
    return this.request('/api/chat/threads', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  }

  async listMessages(threadId: string): Promise<ChatMessage[]> {
    return this.request(`/api/chat/threads/${encodeURIComponent(threadId)}/messages`);
  }

  async streamMessage(
    threadId: string,
    payload: { content: string; context?: ChatContext | null },
    onChunk: (delta: string) => void,
    signal?: AbortSignal,
  ): Promise<ChatMessage> {
    const url = `${this.baseUrl()}/api/chat/threads/${encodeURIComponent(threadId)}/stream`;
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok || !res.body) {
      throw new ApiError(`Chat stream failed (${res.status})`, res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';
    let finalMessage: ChatMessage | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trimEnd();
        if (line === '') {
          currentEvent = 'message';
          continue;
        }
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
          continue;
        }
        if (line.startsWith('data:')) {
          const dataStr = line.slice(5).trim();
          if (!dataStr) continue;
          const parsed = JSON.parse(dataStr);
          if (currentEvent === 'chunk' && parsed.delta) {
            onChunk(parsed.delta);
          } else if (currentEvent === 'done' && parsed.message) {
            finalMessage = parsed.message as ChatMessage;
          } else if (currentEvent === 'error') {
            throw new ApiError(parsed.error || 'Stream error', 500);
          }
        }
      }
    }

    if (!finalMessage) {
      throw new ApiError('Stream ended without final message', 500);
    }
    return finalMessage;
  }

  async subscribeEvents(onEvent: (ev: LiveEvent) => void, signal: AbortSignal): Promise<void> {
    const url = `${this.baseUrl()}/api/events`;
    const res = await fetch(url, {
      method: 'GET',
      headers: this.headers({ accept: 'text/event-stream' }),
      signal,
    });
    if (!res.ok || !res.body) {
      throw new ApiError(`Event stream failed (${res.status})`, res.status);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr) continue;
        try {
          onEvent(JSON.parse(dataStr) as LiveEvent);
        } catch {
          // ignore malformed event
        }
      }
    }
  }
}
