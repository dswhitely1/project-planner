import { Hono } from 'hono';
import { CommentInputSchema } from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { idParam, jsonBody } from '../../lib/http';
import * as comments from './service';

/** Mounted at /api; owns /issues/:id/comments and /comments/:id. */
export function commentRoutes(db: Db) {
  const r = new Hono();
  r.get('/issues/:id/comments', (c) => c.json(comments.list(db, idParam(c))));
  r.post('/issues/:id/comments', async (c) => {
    const { body } = parseOrThrow(CommentInputSchema, await jsonBody(c));
    return c.json(comments.create(db, idParam(c), body), 201);
  });
  r.patch('/comments/:id', async (c) => {
    const { body } = parseOrThrow(CommentInputSchema, await jsonBody(c));
    return c.json(comments.update(db, idParam(c), body));
  });
  r.delete('/comments/:id', (c) => {
    comments.remove(db, idParam(c));
    return c.body(null, 204);
  });
  return r;
}
