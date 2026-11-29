import { AsyncLocalStorage } from 'node:async_hooks';
import type { MiddlewareHandler } from 'hono';

/**
 * Who is making the current change (ADR-009). Self-asserted attribution, not
 * authentication. Set per request from `X-Planner-Actor`; defaults to "user".
 */
export const DEFAULT_ACTOR = 'user';
export const ACTOR_HEADER = 'x-planner-actor';
export const ACTOR_RE = /^[a-z0-9-]{1,32}$/;

const store = new AsyncLocalStorage<string>();

export const currentActor = (): string => store.getStore() ?? DEFAULT_ACTOR;

/** Runs `fn` with `actor` as the current actor (for scripts and tests). */
export function runAsActor<T>(actor: string, fn: () => T): T {
  return store.run(actor, fn);
}

export const actorContext: MiddlewareHandler = async (c, next) => {
  const raw = c.req.header(ACTOR_HEADER);
  if (raw !== undefined && !ACTOR_RE.test(raw)) {
    return c.json(
      {
        error: {
          code: 'invalid_actor',
          message: `${ACTOR_HEADER} must match ${ACTOR_RE.source}`,
        },
      },
      400,
    );
  }
  return store.run(raw ?? DEFAULT_ACTOR, () => next());
};
