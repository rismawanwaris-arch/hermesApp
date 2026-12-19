import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type { ChatContext, ChatMessage, ChatThread } from '@hermes-hub/shared';

interface ThreadRow {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  thread_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  context_json: string | null;
  created_at: string;
}

export class ChatRepo {
  constructor(private readonly db: Database.Database) {}

  listThreads(): ChatThread[] {
    const rows = this.db
      .prepare('SELECT * FROM chat_threads ORDER BY updated_at DESC')
      .all() as ThreadRow[];
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  getThread(id: string): ChatThread | null {
    const row = this.db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(id) as ThreadRow | undefined;
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  createThread(title: string = 'Obrolan Baru'): ChatThread {
    const id = randomUUID();
    const nowIso = new Date().toISOString();
    this.db
      .prepare('INSERT INTO chat_threads (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(id, title, nowIso, nowIso);
    return { id, title, createdAt: nowIso, updatedAt: nowIso };
  }

  deleteThread(id: string): boolean {
    const info = this.db.prepare('DELETE FROM chat_threads WHERE id = ?').run(id);
    return info.changes > 0;
  }

  ensureDefaultThread(): ChatThread {
    const existing = this.listThreads();
    if (existing.length > 0) return existing[0];
    return this.createThread('Hermes Utama');
  }

  listMessages(threadId: string, limit: number = 100): ChatMessage[] {
    const rows = this.db
      .prepare('SELECT * FROM chat_messages WHERE thread_id = ? ORDER BY created_at ASC LIMIT ?')
      .all(threadId, limit) as MessageRow[];
    return rows.map((r) => ({
      id: r.id,
      threadId: r.thread_id,
      role: r.role,
      content: r.content,
      context: r.context_json ? (JSON.parse(r.context_json) as ChatContext) : null,
      createdAt: r.created_at,
    }));
  }

  appendMessage(
    threadId: string,
    msg: { role: 'user' | 'assistant' | 'system'; content: string; context?: ChatContext | null },
  ): ChatMessage {
    const id = randomUUID();
    const nowIso = new Date().toISOString();
    const contextJson = msg.context ? JSON.stringify(msg.context) : null;

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          'INSERT INTO chat_messages (id, thread_id, role, content, context_json, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(id, threadId, msg.role, msg.content, contextJson, nowIso);

      this.db.prepare('UPDATE chat_threads SET updated_at = ? WHERE id = ?').run(nowIso, threadId);
    });
    tx();

    return {
      id,
      threadId,
      role: msg.role,
      content: msg.content,
      context: msg.context ?? null,
      createdAt: nowIso,
    };
  }
}
