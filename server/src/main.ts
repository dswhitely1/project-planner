import { serve } from '@hono/node-server';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { HOST, loadConfig } from './config';
import { openDatabase } from './db/client';
import { localOrigins } from './lib/guards';
import { createLogger } from './lib/logger';

const config = loadConfig();

// Data, logs and backups are private to the user (0700 dirs, 0600 files).
process.umask(0o077);

try {
  fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(config.dataDir, 0o700);
  fs.accessSync(config.dataDir, fs.constants.W_OK);
} catch {
  console.error(`Data directory is not writable: ${config.dataDir}`);
  process.exit(1);
}

const logger = createLogger(path.join(config.dataDir, 'logs'));

let opened;
try {
  opened = await openDatabase(config.dataDir);
} catch (err) {
  logger.error('Failed to open or migrate database', err);
  logger.error(
    `If the database is damaged, restore a backup from ${path.join(config.dataDir, 'backups')} ` +
      'with: npm run restore -- <file>  (see docs/runbook.md)',
  );
  process.exit(1);
}
if (opened.backupPath) logger.info(`Pre-migration backup written to ${opened.backupPath}`);

const webDist =
  config.webDir ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
const app = createApp({
  db: opened.db,
  logger,
  staticDir: config.production ? webDist : undefined,
  // The app itself, plus the Vite dev server (which proxies /api) outside production.
  allowedOrigins: localOrigins(config.production ? [config.port] : [config.port, 5173]),
});

const server = serve({ fetch: app.fetch, hostname: HOST, port: config.port }, (info) => {
  logger.info(`Planner listening on http://${HOST}:${info.port} (data: ${config.dataDir})`);
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    logger.error(`Port ${config.port} is already in use. Set PORT to use another port.`);
  } else {
    logger.error('Server error', err);
  }
  process.exit(1);
});

const shutdown = () => {
  server.close();
  opened.db.$client.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
