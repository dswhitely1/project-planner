import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { serveStatic } from '@hono/node-server/serve-static';
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from './db/client';
import { AppError } from './lib/errors';
import { actorContext } from './lib/actor';
import { localOnly, securityHeaders } from './lib/guards';
import { silentLogger, type Logger } from './lib/logger';
import { apiRoutes } from './routes';

export interface AppOptions {
  db: Db;
  logger?: Logger;
  /** Absolute path to the built web app; when set, it is served with SPA fallback. */
  staticDir?: string;
  /** Exact origins allowed to make writes; see `localOrigins()`. */
  allowedOrigins?: Set<string>;
}

export const MAX_BODY_BYTES = 1_000_000;

export function createApp({ db, logger = silentLogger, staticDir, allowedOrigins }: AppOptions) {
  const app = new Hono();

  app.use('*', securityHeaders);
  app.use('*', localOnly({ allowedOrigins }));
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) =>
        c.json({ error: { code: 'payload_too_large', message: 'Request body too large' } }, 413),
    }),
  );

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

  app.use('/api/*', actorContext);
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
