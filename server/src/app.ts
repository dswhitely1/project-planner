import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from './db/client';
import { AppError } from './lib/errors';
import { localOnly } from './lib/guards';
import { silentLogger, type Logger } from './lib/logger';
import { apiRoutes } from './routes';

export interface AppOptions {
  db: Db;
  logger?: Logger;
  /** Absolute path to the built web app; when set, it is served with SPA fallback. */
  staticDir?: string;
}

export function createApp({ db, logger = silentLogger, staticDir }: AppOptions) {
  const app = new Hono();

  app.use('*', localOnly);

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json(
        { error: { code: err.code, message: err.message, details: err.details } },
        err.status,
      );
    }
    logger.error(`${c.req.method} ${c.req.path}`, err);
    return c.json({ error: { code: 'internal_error', message: 'Unexpected server error' } }, 500);
  });

  app.route('/api', apiRoutes(db));
  app.all('/api/*', (c) =>
    c.json({ error: { code: 'not_found', message: 'Route not found' } }, 404),
  );

  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    const root = path.relative(process.cwd(), staticDir) || '.';
    const indexHtml = fs.readFileSync(path.join(staticDir, 'index.html'), 'utf8');
    app.use('*', serveStatic({ root }));
    app.get('*', (c) => c.html(indexHtml));
  }

  return app;
}
