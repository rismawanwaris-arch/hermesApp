import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultWebDist = path.resolve(__dirname, '../../web/dist');

async function main() {
  const config = loadConfig();
  const webDistDir =
    config.webDistDir || (fs.existsSync(defaultWebDist) ? defaultWebDist : undefined);

  const app = await buildApp({
    dbPath: config.dbPath,
    hermesMode: config.hermesMode,
    hermesApiUrl: config.hermesApiUrl,
    hermesApiKey: config.hermesApiKey,
    hermesDataDir: config.hermesDataDir,
    appAccessToken: config.appAccessToken,
    mcpInternalToken: config.mcpInternalToken,
    timeZone: config.timeZone,
    cronSyncIntervalMs: config.cronSyncIntervalMs,
    outboundWebhookUrl: config.outboundWebhookUrl,
    webDistDir,
  });

  app.services.syncService.startPolling(config.cronSyncIntervalMs);

  const address = await app.listen({ port: config.port, host: config.host });
  console.log(`Hermes Hub server listening on ${address} (mode=${config.hermesMode}, tz=${config.timeZone})`);
}

main().catch((err) => {
  console.error('Failed to start Hermes Hub server:', err);
  process.exit(1);
});
