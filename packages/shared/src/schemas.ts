import { z } from 'zod';

export const PrioritySchema = z.enum(['low', 'normal', 'high']);
export type Priority = z.infer<typeof PrioritySchema>;

export const SourceSchema = z.enum(['user', 'hermes', 'cron']);
export type Source = z.infer<typeof SourceSchema>;

export const JobdeskStatusSchema = z.enum(['active', 'done', 'archived']);
export type JobdeskStatus = z.infer<typeof JobdeskStatusSchema>;

export const JobdeskSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  notes: z.string().nullable().optional(),
  priority: PrioritySchema.default('normal'),
  isRecurringDaily: z.boolean().default(false),
  dueDate: z.string().nullable().optional(),
  source: SourceSchema.default('user'),
  sourceRef: z.string().nullable().optional(),
  status: JobdeskStatusSchema.default('active'),
  doneToday: z.boolean().default(false),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type Jobdesk = z.infer<typeof JobdeskSchema>;

export const CreateJobdeskInputSchema = z.object({
  title: z.string().trim().min(1),
  notes: z.string().nullable().optional(),
  priority: PrioritySchema.default('normal'),
  isRecurringDaily: z.boolean().default(false),
  dueDate: z.string().nullable().optional(),
  source: SourceSchema.default('user'),
  sourceRef: z.string().nullable().optional(),
});
export type CreateJobdeskInput = z.infer<typeof CreateJobdeskInputSchema>;

export const UpdateJobdeskInputSchema = z.object({
  title: z.string().trim().min(1).optional(),
  notes: z.string().nullable().optional(),
  priority: PrioritySchema.optional(),
  isRecurringDaily: z.boolean().optional(),
  dueDate: z.string().nullable().optional(),
  status: JobdeskStatusSchema.optional(),
});
export type UpdateJobdeskInput = z.infer<typeof UpdateJobdeskInputSchema>;

export const RepeatRuleSchema = z.enum(['none', 'daily', 'weekdays', 'weekly']);
export type RepeatRuleType = z.infer<typeof RepeatRuleSchema>;

export const ReminderStatusSchema = z.enum(['active', 'snoozed', 'done']);
export type ReminderStatus = z.infer<typeof ReminderStatusSchema>;

export const ReminderSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  notes: z.string().nullable().optional(),
  remindAt: z.string().datetime(),
  repeatRule: RepeatRuleSchema.default('none'),
  status: ReminderStatusSchema.default('active'),
  snoozedUntil: z.string().datetime().nullable().optional(),
  source: SourceSchema.default('user'),
  notificationId: z.number().int().positive(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type Reminder = z.infer<typeof ReminderSchema>;

export const CreateReminderInputSchema = z.object({
  title: z.string().trim().min(1),
  notes: z.string().nullable().optional(),
  remindAt: z.string().datetime(),
  repeatRule: RepeatRuleSchema.default('none'),
  source: SourceSchema.default('user'),
});
export type CreateReminderInput = z.infer<typeof CreateReminderInputSchema>;

export const UpdateReminderInputSchema = z.object({
  title: z.string().trim().min(1).optional(),
  notes: z.string().nullable().optional(),
  remindAt: z.string().datetime().optional(),
  repeatRule: RepeatRuleSchema.optional(),
  status: ReminderStatusSchema.optional(),
});
export type UpdateReminderInput = z.infer<typeof UpdateReminderInputSchema>;

export const CronJobSchema = z.object({
  id: z.string(),
  name: z.string(),
  schedule: z.string(),
  scheduleHuman: z.string(),
  state: z.enum(['scheduled', 'paused', 'running', 'disabled']).default('scheduled'),
  lastStatus: z.enum(['success', 'failed', 'running', 'unknown']).default('unknown'),
  lastRunAt: z.string().nullable().optional(),
  nextRunAt: z.string().nullable().optional(),
  promptPreview: z.string().nullable().optional(),
});
export type CronJob = z.infer<typeof CronJobSchema>;

export const CronRunSchema = z.object({
  runId: z.string(),
  jobId: z.string(),
  jobName: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable().optional(),
  status: z.enum(['success', 'failed', 'running']),
  summaryPreview: z.string(),
  outputMarkdown: z.string(),
  isRead: z.boolean().default(false),
  isPinned: z.boolean().default(false),
});
export type CronRun = z.infer<typeof CronRunSchema>;

export const ChatContextSchema = z.object({
  type: z.enum(['cron_run', 'jobdesk']),
  refId: z.string(),
  title: z.string(),
  excerpt: z.string(),
});
export type ChatContext = z.infer<typeof ChatContextSchema>;

export const ChatThreadSchema = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type ChatThread = z.infer<typeof ChatThreadSchema>;

export const ChatMessageSchema = z.object({
  id: z.string(),
  threadId: z.string().optional(),
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
  context: ChatContextSchema.nullable().optional(),
  failed: z.boolean().optional(),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const TodayStatsSchema = z.object({
  cronsDoneToday: z.number().int().nonnegative(),
  cronsTotalToday: z.number().int().nonnegative(),
  cronsFailedToday: z.number().int().nonnegative(),
  jobdesksDone: z.number().int().nonnegative(),
  jobdesksTotal: z.number().int().nonnegative(),
  remindersActive: z.number().int().nonnegative(),
});
export type TodayStats = z.infer<typeof TodayStatsSchema>;

export const TodaySummarySchema = z.object({
  dateKey: z.string(),
  stats: TodayStatsSchema,
  latestCronRun: CronRunSchema.nullable(),
  jobdesks: z.array(JobdeskSchema),
  upcomingReminders: z.array(ReminderSchema),
});
export type TodaySummary = z.infer<typeof TodaySummarySchema>;

export const HealthStatusSchema = z.object({
  ok: z.boolean(),
  mode: z.enum(['live', 'mock']),
  timeZone: z.string(),
  hermesApi: z.object({
    reachable: z.boolean(),
    latencyMs: z.number().nullable().optional(),
    error: z.string().nullable().optional(),
  }),
  hermesVolume: z.object({
    readable: z.boolean(),
    jobsCount: z.number().int().nonnegative(),
    error: z.string().nullable().optional(),
  }),
  mcp: z.object({
    lastCallAt: z.string().nullable(),
  }),
  serverTime: z.string(),
});
export type HealthStatus = z.infer<typeof HealthStatusSchema>;

export const LiveEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('mcp_mutation'),
    entity: z.enum(['jobdesk', 'reminder']),
    summary: z.string(),
    timestamp: z.string().optional(),
  }),
  z.object({
    type: z.literal('jobdesk_updated'),
    id: z.string().optional(),
  }),
  z.object({
    type: z.literal('reminder_updated'),
    id: z.string().optional(),
  }),
  z.object({
    type: z.literal('cron_updated'),
    added: z.number().int().optional(),
  }),
]);
export type LiveEvent = z.infer<typeof LiveEventSchema>;

export const OfflineMutationSchema = z.object({
  id: z.string(),
  kind: z.enum(['toggle_jobdesk', 'snooze_reminder', 'complete_reminder']),
  targetId: z.string(),
  payload: z.record(z.unknown()).default({}),
  createdAt: z.string(),
});
export type OfflineMutation = z.infer<typeof OfflineMutationSchema>;
