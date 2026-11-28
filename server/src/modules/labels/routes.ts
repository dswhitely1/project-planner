import { Hono } from 'hono';
import { CreateLabelSchema, UpdateLabelSchema } from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { idParam, jsonBody } from '../../lib/http';
import * as labels from './service';

export function labelRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) => c.json(labels.list(db)));
  r.post('/', async (c) =>
    c.json(labels.create(db, parseOrThrow(CreateLabelSchema, await jsonBody(c))), 201),
  );
  r.patch('/:id', async (c) =>
    c.json(labels.update(db, idParam(c), parseOrThrow(UpdateLabelSchema, await jsonBody(c)))),
  );
  r.delete('/:id', (c) => {
    labels.remove(db, idParam(c));
    return c.body(null, 204);
  });
  return r;
}
