import { formatCronHuman, type CronJob } from '@hermes-hub/shared';
import type { CronRunInput } from '../services/cron-cache-repo.js';
import type {
  HermesAdapter,
  HermesHealthProbe,
  HermesVolumeProbe,
  TriggerCronResult,
} from './types.js';

export interface MockAdapterOptions {
  triggerSupported?: boolean;
  chunkDelayMs?: number;
  onStreamAbort?: () => void;
}

export class MockHermesAdapter implements HermesAdapter {
  private readonly triggerSupported: boolean;
  private readonly chunkDelayMs: number;
  private readonly onStreamAbort?: () => void;

  constructor(opts: MockAdapterOptions = {}) {
    this.triggerSupported = opts.triggerSupported ?? true;
    this.chunkDelayMs = opts.chunkDelayMs ?? 15;
    this.onStreamAbort = opts.onStreamAbort;
  }

  async checkHealth(): Promise<HermesHealthProbe> {
    return { reachable: true, latencyMs: 12, error: null };
  }

  async checkVolume(): Promise<HermesVolumeProbe> {
    return { readable: true, jobsCount: 3, error: null };
  }

  async listCrons(): Promise<CronJob[]> {
    const now = new Date().toISOString();
    return [
      {
        id: 'daily-report',
        name: 'Cron Laporan Harian',
        schedule: '0 7 * * *',
        scheduleHuman: formatCronHuman('0 7 * * *'),
        state: 'scheduled',
        lastStatus: 'success',
        lastRunAt: now,
        nextRunAt: null,
        promptPreview: 'Buat ringkasan kesehatan server ZimaOS, disk, dan jobdesk hari ini.',
      },
      {
        id: 'container-health',
        name: 'Cek Kesehatan Container',
        schedule: '0 */6 * * *',
        scheduleHuman: formatCronHuman('0 */6 * * *'),
        state: 'scheduled',
        lastStatus: 'success',
        lastRunAt: now,
        nextRunAt: null,
        promptPreview: 'Periksa status container Docker dan penggunaan memori.',
      },
      {
        id: 'weekly-recap',
        name: 'Rekap Mingguan Jobdesk',
        schedule: '0 18 * * 5',
        scheduleHuman: formatCronHuman('0 18 * * 5'),
        state: 'scheduled',
        lastStatus: 'success',
        lastRunAt: now,
        nextRunAt: null,
        promptPreview: 'Rekap semua jobdesk selesai minggu ini.',
      },
    ];
  }

  async readCronRuns(): Promise<CronRunInput[]> {
    const now = Date.now();
    const t1 = new Date(now - 3600_000).toISOString();
    const t1End = new Date(now - 3580_000).toISOString();
    const t2 = new Date(now - 7200_000).toISOString();
    const t2End = new Date(now - 7185_000).toISOString();

    return [
      {
        runId: 'mock-run-daily-1',
        jobId: 'daily-report',
        jobName: 'Cron Laporan Harian',
        startedAt: t1,
        endedAt: t1End,
        status: 'success',
        summaryPreview: 'Semua container ZimaOS sehat. Disk /DATA terpakai 64%, RAM 42%.',
        outputMarkdown: [
          '## Laporan Harian ZimaOS',
          '',
          '- **Status Container:** Semua 8 container berjalan normal (`hermes-agent`, `hermes-hub`, `tailscale-hub`).',
          '- **Disk `/DATA`:** 64% terpakai (sisa 1.4 TB).',
          '- **Memori:** 42% (3.4 GB / 8 GB).',
          '',
          '### Rekomendasi',
          '1. Review log container mingguan sebelum akhir pekan.',
          '2. Pastikan backup otomatis ke NAS selesai tepat waktu.',
        ].join('\n'),
      },
      {
        runId: 'mock-run-container-1',
        jobId: 'container-health',
        jobName: 'Cek Kesehatan Container',
        startedAt: t2,
        endedAt: t2End,
        status: 'success',
        summaryPreview: 'Tidak ada restart container dalam 6 jam terakhir.',
        outputMarkdown: [
          '## Cek Kesehatan Container',
          '',
          'Tidak ditemukan container yang mengalami restart atau OOM dalam 6 jam terakhir.',
        ].join('\n'),
      },
    ];
  }

  async triggerCronRun(jobId: string): Promise<TriggerCronResult> {
    if (!this.triggerSupported) {
      return {
        supported: false,
        reason: 'Endpoint trigger manual tidak didukung pada mode ini.',
        fallbackPrompt: `Tolong jalankan cron "${jobId}" sekarang dan berikan ringkasan hasilnya.`,
      };
    }
    return { supported: true, message: `Cron ${jobId} berhasil dijalankan (mock).` };
  }

  async *streamChat(
    messages: Array<{ role: string; content: string }>,
    signal: AbortSignal,
  ): AsyncGenerator<string> {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const reply =
      `Halo! Saya **Hermes** (mode mock). Saya menerima pesan Anda: "${lastUser}". ` +
      `Semua sistem ZimaOS terpantau stabil dan siap membantu mengelola jobdesk serta pengingat Anda.`;

    const words = reply.split(' ');
    for (let i = 0; i < words.length; i++) {
      if (signal.aborted) {
        this.onStreamAbort?.();
        return;
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, this.chunkDelayMs);
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            this.onStreamAbort?.();
            resolve();
          },
          { once: true },
        );
      });
      if (signal.aborted) {
        this.onStreamAbort?.();
        return;
      }
      yield (i === 0 ? '' : ' ') + words[i];
    }
  }
}
