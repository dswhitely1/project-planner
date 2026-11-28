import { Hono } from 'hono';
import { CreateSavedFilterSchema, ReorderSchema, UpdateSavedFilterSchema } from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { idParam, jsonBody } from '../../lib/http';
import * as filters from './service';

export function filterRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) => c.json(filters.list(db)));
  r.post('/', async (c) =>
    c.json(filters.create(db, parseOrThrow(CreateSavedFilterSchema, await jsonBody(c))), 201),
  );
  r.post('/reorder', async (c) =>
    c.json(filters.reorder(db, parseOrThrow(ReorderSchema, await jsonBody(c)).ids)),
  );
  r.patch('/:id', async (c) =>
    c.json(
      filters.update(db, idParam(c), parseOrThrow(UpdateSavedFilterSchema, await jsonBody(c))),
    ),
  );
  r.delete('/:id', (c) => {
    filters.remove(db, idParam(c));
    return c.body(null, 204);
  });
  return r;
}
