import React, { useEffect, useRef, useState } from 'react';
import { BellPlus, CheckSquare, Plus, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import type { ChatContext, ChatMessage, ChatThread } from '@hermes-hub/shared';
import { MarkdownView } from './MarkdownView.js';

export interface ChatPanelProps {
  threads: ChatThread[];
  activeThreadId: string | null;
  messages: ChatMessage[];
  streamingText: string;
  isStreaming?: boolean;
  pendingContext: ChatContext | null;
  prefillPrompt?: string;
  onSelectThread: (id: string) => void;
  onNewThread: () => void;
  onSend: (content: string, context?: ChatContext | null) => void;
  onRetry: (messageId: string) => void;
  onClearContext: () => void;
  onPromoteToJobdesk: (text: string) => void;
  onPromoteToReminder: (text: string) => void;
}

export function ChatPanel({
  threads,
  activeThreadId,
  messages,
  streamingText,
  isStreaming = false,
  pendingContext,
  prefillPrompt,
  onSelectThread,
  onNewThread,
  onSend,
  onRetry,
  onClearContext,
  onPromoteToJobdesk,
  onPromoteToReminder,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefillPrompt) {
      setInput(prefillPrompt);
    }
  }, [prefillPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length, streamingText]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    onSend(trimmed, pendingContext);
    setInput('');
  };

  return (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <select
            value={activeThreadId ?? ''}
            onChange={(e) => onSelectThread(e.target.value)}
            className="truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {threads.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={onNewThread}
          title="Thread Baru"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Baru
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && !streamingText && (
          <div className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Mulai percakapan dengan Hermes Agent di ZimaOS.
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm ${
                m.role === 'user'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100'
              }`}
            >
              {m.context && (
                <div className="mb-1.5 rounded-lg bg-black/15 px-2 py-1 text-[11px]">
                  Konteks: {m.context.title}
                </div>
              )}
              {m.role === 'assistant' ? (
                <MarkdownView content={m.content} />
              ) : (
                <p className="whitespace-pre-wrap">{m.content}</p>
              )}
            </div>

            {m.failed && (
              <button
                type="button"
                onClick={() => onRetry(m.id)}
                className="mt-1 inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300"
              >
                <RotateCcw className="h-3 w-3" />
                Kirim Ulang
              </button>
            )}

            {m.role === 'assistant' && (
              <div className="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPromoteToJobdesk(m.content)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400"
                >
                  <CheckSquare className="h-3 w-3" />
                  Jadikan Jobdesk
                </button>
                <button
                  type="button"
                  onClick={() => onPromoteToReminder(m.content)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-amber-600 dark:text-slate-400"
                >
                  <BellPlus className="h-3 w-3" />
                  Buat Pengingat
                </button>
              </div>
            )}
          </div>
        ))}

        {streamingText && (
          <div className="flex flex-col items-start">
            <div className="max-w-[88%] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950">
              <MarkdownView content={streamingText} />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Chips + Context + Input */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {pendingContext && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200">
            <span className="truncate font-medium">Konteks: {pendingContext.title}</span>
            <button
              type="button"
              onClick={onClearContext}
              aria-label="Hapus konteks"
              className="rounded p-0.5 hover:bg-indigo-200/60 dark:hover:bg-indigo-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="mb-2 flex flex-wrap gap-1.5">
          {['Ringkas hari ini', 'Cek status cron', '+ Pengingat'].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setInput(chip === '+ Pengingat' ? 'Tolong buatkan pengingat untuk ' : chip)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Tulis pesan ke Hermes..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isStreaming}
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="Kirim"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
