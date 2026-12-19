import { useCallback, useEffect, useState } from 'react';
import type { ChatContext, ChatMessage, ChatThread } from '@hermes-hub/shared';
import { AppShell, type NavTab } from './components/AppShell.js';
import { ChatPanel } from './components/ChatPanel.js';
import { ToastBanner } from './components/ToastBanner.js';
import { CronPage } from './pages/CronPage.js';
import { SettingsPage } from './pages/SettingsPage.js';
import { TasksPage } from './pages/TasksPage.js';
import { TodayPage } from './pages/TodayPage.js';
import { AppStoreProvider, useAppStore } from './state/app-store.js';

function HermesHubInner() {
  const {
    needsOnboarding,
    connection,
    connectionStatus,
    today,
    crons,
    runs,
    jobdesks,
    reminders,
    pendingMutations,
    lastToast,
    dismissToast,
    createJobdesk,
    toggleJobdesk,
    deleteJobdesk,
    createReminder,
    snoozeReminder,
    completeReminder,
    deleteReminder,
    markCronRun,
    triggerCron,
    apiClient,
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [selectedRunId, setSelectedRunId] = useState<string | undefined>(undefined);

  // Chat state
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingContext, setPendingContext] = useState<ChatContext | null>(null);
  const [prefillPrompt, setPrefillPrompt] = useState<string | undefined>(undefined);

  const loadThreads = useCallback(async () => {
    if (!connection.serverUrl || !connection.accessToken) return;
    try {
      const list = await apiClient.listThreads();
      setThreads(list);
      if (list.length > 0 && !activeThreadId) {
        setActiveThreadId(list[0].id);
      }
    } catch {
      // offline or unconfigured
    }
  }, [apiClient, connection.serverUrl, connection.accessToken, activeThreadId]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (!activeThreadId || !connection.serverUrl || !connection.accessToken) return;
    void apiClient
      .listMessages(activeThreadId)
      .then(setMessages)
      .catch(() => {});
  }, [activeThreadId, apiClient, connection.serverUrl, connection.accessToken]);

  const handleNewThread = async () => {
    try {
      const created = await apiClient.createThread(`Obrolan ${threads.length + 1}`);
      setThreads((prev) => [created, ...prev]);
      setActiveThreadId(created.id);
      setMessages([]);
    } catch {
      // ignore offline
    }
  };

  const sendChat = async (content: string, context?: ChatContext | null, retryMsgId?: string) => {
    let tid = activeThreadId;
    if (!tid) {
      try {
        const t = await apiClient.createThread('Hermes Utama');
        setThreads([t]);
        setActiveThreadId(t.id);
        tid = t.id;
      } catch {
        return;
      }
    }

    const tempId = retryMsgId ?? `local-${Date.now()}`;
    if (!retryMsgId) {
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          threadId: tid!,
          role: 'user',
          content,
          context: context ?? null,
          createdAt: new Date().toISOString(),
        },
      ]);
    } else {
      setMessages((prev) => prev.map((m) => (m.id === retryMsgId ? { ...m, failed: false } : m)));
    }

    setPendingContext(null);
    setPrefillPrompt(undefined);
    setIsStreaming(true);
    setStreamingText('');

    try {
      const assistantMsg = await apiClient.streamMessage(
        tid!,
        { content, context },
        (delta) => setStreamingText((prev) => prev + delta),
      );
      setStreamingText('');
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setStreamingText('');
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, failed: true } : m)));
    } finally {
      setIsStreaming(false);
    }
  };

  const handleRetry = (msgId: string) => {
    const failed = messages.find((m) => m.id === msgId);
    if (!failed) return;
    void sendChat(failed.content, failed.context, msgId);
  };

  const handleAskHermes = (ctx: ChatContext, prompt?: string) => {
    setPendingContext(ctx);
    if (prompt) setPrefillPrompt(prompt);
    if (window.innerWidth < 1024) {
      setActiveTab('chat');
    }
  };

  const handlePromoteToJobdesk = (text: string) => {
    const title = text.split('\n')[0].replace(/^[#*\-\s]+/, '').slice(0, 80) || 'Tindak lanjut Hermes';
    void createJobdesk({
      title,
      notes: text,
      source: 'hermes',
      priority: 'normal',
      isRecurringDaily: false,
    });
  };

  const handlePromoteToReminder = (text: string) => {
    const title = text.split('\n')[0].replace(/^[#*\-\s]+/, '').slice(0, 80) || 'Pengingat Hermes';
    const remindAt = new Date(Date.now() + 3600_000).toISOString();
    void createReminder({ title, notes: text, remindAt, repeatRule: 'none', source: 'hermes' });
  };

  if (needsOnboarding) {
    return <SettingsPage isOnboarding />;
  }

  const unreadCronCount = runs.filter((r) => !r.isRead).length;

  const chatNode = (
    <ChatPanel
      threads={threads}
      activeThreadId={activeThreadId}
      messages={messages}
      streamingText={streamingText}
      isStreaming={isStreaming}
      pendingContext={pendingContext}
      prefillPrompt={prefillPrompt}
      onSelectThread={setActiveThreadId}
      onNewThread={handleNewThread}
      onSend={(c, ctx) => void sendChat(c, ctx)}
      onRetry={handleRetry}
      onClearContext={() => setPendingContext(null)}
      onPromoteToJobdesk={handlePromoteToJobdesk}
      onPromoteToReminder={handlePromoteToReminder}
    />
  );

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        connectionStatus={connectionStatus}
        pendingMutationsCount={pendingMutations.length}
        unreadCronCount={unreadCronCount}
        chatSlot={chatNode}
      >
        {activeTab === 'today' && (
          <TodayPage
            summary={today}
            onToggleJobdesk={(id) => void toggleJobdesk(id)}
            onCompleteReminder={(id) => void completeReminder(id)}
            onSnoozeReminder={(id, mins) => void snoozeReminder(id, mins)}
            onOpenReport={(runId) => {
              setSelectedRunId(runId);
              setActiveTab('cron');
            }}
            onAskHermes={(ctx) => handleAskHermes(ctx)}
            onOpenChat={() => setActiveTab('chat')}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'cron' && (
          <CronPage
            crons={crons}
            runs={runs}
            selectedRunId={selectedRunId}
            onMarkRun={(id, patch) => void markCronRun(id, patch)}
            onTriggerCron={triggerCron}
            onAskHermes={handleAskHermes}
            onRequestNewCron={() =>
              handleAskHermes(
                { type: 'cron_run', refId: 'new-cron', title: 'Buat Cron Baru', excerpt: 'Permintaan cron' },
                'Tolong buatkan jadwal cron baru untuk: ',
              )
            }
          />
        )}

        {(activeTab === 'tasks' || activeTab === 'jobdesks' || activeTab === 'reminders') && (
          <TasksPage
            mode={activeTab === 'jobdesks' ? 'jobdesks' : activeTab === 'reminders' ? 'reminders' : 'combined'}
            jobdesks={jobdesks}
            reminders={reminders}
            onCreateJobdesk={createJobdesk}
            onToggleJobdesk={(id) => void toggleJobdesk(id)}
            onDeleteJobdesk={(id) => void deleteJobdesk(id)}
            onCreateReminder={createReminder}
            onSnoozeReminder={(id, val) => void snoozeReminder(id, val)}
            onCompleteReminder={(id) => void completeReminder(id)}
            onDeleteReminder={(id) => void deleteReminder(id)}
          />
        )}

        {activeTab === 'chat' && <div className="h-[calc(100dvh-7.5rem)] lg:hidden">{chatNode}</div>}

        {activeTab === 'settings' && <SettingsPage />}
      </AppShell>

      <ToastBanner toast={lastToast} onDismiss={dismissToast} />
    </>
  );
}

export function App() {
  return (
    <AppStoreProvider>
      <HermesHubInner />
    </AppStoreProvider>
  );
}
export default App;
