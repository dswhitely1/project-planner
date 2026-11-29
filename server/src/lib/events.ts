import type { Hono, MiddlewareHandler } from 'hono';
import { streamSSE } from 'hono/streaming';
import { currentActor } from './actor';

/**
 * Realtime change hints (ADR-011). Content-free on purpose: clients refetch through their
 * normal queries, so the stream never carries titles, bodies or ids.
 */
export const SCOPES = [
  'issues',
  'comments',
  'sprints',
  'labels',
  'statuses',
  'projects',
  'filters',
] as const;
export type Scope = (typeof SCOPES)[number];
export type ChangeEvent = { scope: Scope; actor: string; client: string | null };

export interface EventBus {
  subscribe(fn: (e: ChangeEvent) => void): () => void;
  publish(e: ChangeEvent): void;
  /** Number of subscribers (for tests and diagnostics). */
  size(): number;
}

export function createEventBus(): EventBus {
  const subs = new Set<(e: ChangeEvent) => void>();
  return {
    subscribe(fn) {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    publish(e) {
      for (const fn of subs) {
        try {
          fn(e);
        } catch {
          // One broken subscriber (e.g. a closed stream) must not stop the others.
        }
      }
    },
    size: () => subs.size,
  };
}

const KNOWN = new Set<string>(SCOPES);

/** Which kind of thing a write to `path` changes, or null for paths that aren't data. */
export function scopeOf(path: string): Scope | null {
  const parts = path
    .replace(/^\/api\/?/, '')
    .split('/')
    .filter(Boolean);
  // Nested collections: /issues/:id/comments, /projects/:id/statuses[/reorder].
  if (parts[0] === 'issues' && parts[2] === 'comments') return 'comments';
  if (parts[0] === 'projects' && parts[2] === 'statuses') return 'statuses';
  const first = parts[0];
  return first && KNOWN.has(first) ? (first as Scope) : null;
}

export const CLIENT_HEADER = 'x-planner-client';
export const CLIENT_RE = /^[A-Za-z0-9-]{1,64}$/;

/**
 * Publishes one change event after every successful (2xx) write under /api. Must run inside
 * `actorContext` so the actor is known. `X-Planner-Client` is optional, self-asserted
 * attribution (which browser tab made the change), validated like the actor header.
 */
export function publishChanges(bus: EventBus): MiddlewareHandler {
  return async (c, next) => {
    const client = c.req.header(CLIENT_HEADER) ?? null;
    if (client !== null && !CLIENT_RE.test(client)) {
      return c.json(
        {
          error: {
            code: 'invalid_client',
            message: `${CLIENT_HEADER} must match ${CLIENT_RE.source}`,
          },
        },
        400,
      );
    }
    await next();
    if (c.req.method === 'GET' || c.req.method === 'HEAD') return;
    if (c.res.status < 200 || c.res.status >= 300) return;
    const scope = scopeOf(c.req.path);
    if (scope) bus.publish({ scope, actor: currentActor(), client });
  };
}

export const HEARTBEAT_MS = 25_000;

/** `GET /api/events`: Server-Sent Events stream of change hints. */
export function eventRoutes(app: Hono, bus: EventBus) {
  app.get('/api/events', (c) =>
    streamSSE(c, async (stream) => {
      const off = bus.subscribe((e) => {
        void stream.writeSSE({ event: 'change', data: JSON.stringify(e) });
      });
      const heartbeat = setInterval(() => void stream.write(': ping\n\n'), HEARTBEAT_MS);
      const closed = new Promise<void>((resolve) => stream.onAbort(resolve));
      try {
        await stream.writeSSE({ event: 'ready', data: '', retry: 2000 });
        await closed;
      } finally {
        clearInterval(heartbeat);
        off();
      }
    }),
  );
}
