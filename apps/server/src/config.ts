export interface ServerConfig {
  port: number;
  host: string;
  dbPath: string;
  hermesMode: 'live' | 'mock';
  hermesApiUrl: string;
  hermesApiKey: string;
  hermesDataDir: string;
  appAccessToken: string;
  mcpInternalToken: string;
  timeZone: string;
  cronSyncIntervalMs: number;
  outboundWebhookUrl?: string;
  webDistDir?: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const hermesMode = env.HERMES_MODE === 'live' ? 'live' : 'mock';
  return {
    port: Number(env.PORT || 3000),
    host: env.HOST || '0.0.0.0',
    dbPath: env.APP_DB_PATH || './data/app.db',
    hermesMode,
    hermesApiUrl: env.HERMES_API_URL || 'http://hermes-agent:8642',
    hermesApiKey: env.HERMES_API_KEY || '',
    hermesDataDir: env.HERMES_DATA_DIR || '/hermes-data',
    appAccessToken: env.APP_ACCESS_TOKEN || 'dev-access-token',
    mcpInternalToken: env.MCP_INTERNAL_TOKEN || 'dev-mcp-token',
    timeZone: env.TZ || 'Asia/Jakarta',
    cronSyncIntervalMs: Number(env.CRON_SYNC_INTERVAL_MS || 30000),
    outboundWebhookUrl: env.OUTBOUND_WEBHOOK_URL || undefined,
    webDistDir: env.WEB_DIST_DIR || undefined,
  };
}
