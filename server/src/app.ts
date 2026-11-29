import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { serveStatic } from '@hono/node-server/serve-static';
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from './db/client';
import { AppError } from './lib/errors';
import { actorContext } from './lib/actor';
import { createEventBus, eventRoutes, publishChanges, type EventBus } from './lib/events';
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
  /** Realtime change bus (ADR-011); a fresh one per app by default. */
  events?: EventBus;
}

export const MAX_BODY_BYTES = 1_000_000;

export function createApp({
  db,
  logger = silentLogger,
  staticDir,
  allowedOrigins,
  events = createEventBus(),
}: AppOptions) {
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
  app.use('/api/*', publishChanges(events));
  eventRoutes(app, events);
  app.route('/api', apiRoutes(db));
  app.all('/api/*', (c) =>
    c.json({ error: { code: 'not_found', message: 'Route not found' } }, 404),
  );

  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    const root = path.relative(process.cwd(), staticDir) || '.';
    const indexPath = path.join(staticDir, 'index.html');
    // Read per request (PLAN-7): a rebuild replaces the hashed bundles, so a copy cached at
    // startup would point at deleted files. Keep the last good copy for a rebuild in progress.
    let lastIndex = fs.readFileSync(indexPath, 'utf8');
    const currentIndex = () => {
      try {
        lastIndex = fs.readFileSync(indexPath, 'utf8');
      } catch {
        // index.html briefly missing mid-rebuild: serve the last good copy.
      }
      return lastIndex;
    };
    app.use('*', serveStatic({ root }));
    // A missing bundle must 404, not get the HTML page (which the browser refuses as a script).
    app.get('/assets/*', (c) => c.text('Not found', 404));
    app.get('*', (c) => {
      c.header('Cache-Control', 'no-cache');
      return c.html(currentIndex());
    });
  }

  return app;
}
