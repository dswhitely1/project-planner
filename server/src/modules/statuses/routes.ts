import { Hono } from 'hono';
import { UpdateStatusSchema } from '@planner/shared';
import type { Db } from '../../db/client';
import { badRequest, parseOrThrow } from '../../lib/errors';
import { idParam, jsonBody } from '../../lib/http';
import * as statuses from './service';

export function statusRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) => c.json(statuses.listAll(db)));
  r.patch('/:id', async (c) =>
    c.json(statuses.update(db, idParam(c), parseOrThrow(UpdateStatusSchema, await jsonBody(c)))),
  );
  r.delete('/:id', (c) => {
    const raw = c.req.query('reassignTo');
    let reassignTo: number | undefined;
    if (raw !== undefined) {
      reassignTo = Number(raw);
      if (!Number.isInteger(reassignTo) || reassignTo <= 0) {
        throw badRequest('invalid_id', 'Invalid reassignTo');
      }
    }
    statuses.remove(db, idParam(c), reassignTo);
    return c.body(null, 204);
  });
  return r;
}
