import type { CronCacheRepo } from '../services/cron-cache-repo.js';
import type { EventEmitter, HermesAdapter } from './types.js';

export class CronSyncService {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly adapter: HermesAdapter,
    private readonly cronCache: CronCacheRepo,
    private readonly eventBus: EventEmitter,
    private readonly outboundWebhookUrl?: string,
  ) {}

  async syncNow(): Promise<{ added: number; failed: number }> {
    const runs = await this.adapter.readCronRuns();
    const { added, newlyFailed } = this.cronCache.upsertRuns(runs);

    if (added > 0 || newlyFailed.length > 0) {
      this.eventBus.emit({ type: 'cron_updated', added });
    }

    if (newlyFailed.length > 0 && this.outboundWebhookUrl) {
      for (const fail of newlyFailed) {
        await fetch(this.outboundWebhookUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            text: `[Hermes Hub] Cron gagal: ${fail.jobName} (${fail.runId})\n${fail.summaryPreview}`,
          }),
        }).catch(() => {});
      }
    }

    return { added, failed: newlyFailed.length };
  }

  startPolling(intervalMs: number): void {
    this.stop();
    this.timer = setInterval(() => {
      void this.syncNow().catch(() => {});
    }, intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
