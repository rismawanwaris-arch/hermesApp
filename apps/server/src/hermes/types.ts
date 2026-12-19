import type { CronJob, LiveEvent } from '@hermes-hub/shared';
import type { CronRunInput } from '../services/cron-cache-repo.js';

export interface HermesHealthProbe {
  reachable: boolean;
  latencyMs: number | null;
  error: string | null;
}

export interface HermesVolumeProbe {
  readable: boolean;
  jobsCount: number;
  error: string | null;
}

export type TriggerCronResult =
  | { supported: true; message: string }
  | { supported: false; reason: string; fallbackPrompt: string };

export interface HermesAdapter {
  checkHealth(): Promise<HermesHealthProbe>;
  checkVolume(): Promise<HermesVolumeProbe>;
  listCrons(): Promise<CronJob[]>;
  readCronRuns(): Promise<CronRunInput[]>;
  triggerCronRun(jobId: string): Promise<TriggerCronResult>;
  streamChat(
    messages: Array<{ role: string; content: string }>,
    signal: AbortSignal,
  ): AsyncGenerator<string>;
}

export interface EventEmitter {
  emit(event: LiveEvent): void;
}
