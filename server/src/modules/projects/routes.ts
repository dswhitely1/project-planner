import { Hono } from 'hono';
import {
  CreateProjectSchema,
  CreateStatusSchema,
  ReorderSchema,
  UpdateProjectSchema,
} from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { idParam, jsonBody } from '../../lib/http';
import * as statuses from '../statuses/service';
import * as projects from './service';

export function projectRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) =>
    c.json(projects.list(db, { includeArchived: c.req.query('includeArchived') === 'true' })),
  );
  r.post('/', async (c) =>
    c.json(projects.create(db, parseOrThrow(CreateProjectSchema, await jsonBody(c))), 201),
  );
  r.get('/by-key/:key', (c) => c.json(projects.getByKey(db, c.req.param('key'))));
  r.get('/:id', (c) => c.json(projects.get(db, idParam(c))));
  r.patch('/:id', async (c) =>
    c.json(projects.update(db, idParam(c), parseOrThrow(UpdateProjectSchema, await jsonBody(c)))),
  );
  r.post('/:id/archive', (c) => c.json(projects.setArchived(db, idParam(c), true)));
  r.post('/:id/unarchive', (c) => c.json(projects.setArchived(db, idParam(c), false)));

  r.get('/:id/statuses', (c) => {
    const id = idParam(c);
    projects.get(db, id);
    return c.json(statuses.list(db, id));
  });
  r.post('/:id/statuses', async (c) => {
    const id = idParam(c);
    projects.get(db, id);
    return c.json(
      statuses.create(db, id, parseOrThrow(CreateStatusSchema, await jsonBody(c))),
      201,
    );
  });
  r.post('/:id/statuses/reorder', async (c) => {
    const id = idParam(c);
    projects.get(db, id);
    return c.json(statuses.reorder(db, id, parseOrThrow(ReorderSchema, await jsonBody(c)).ids));
  });
  return r;
}
