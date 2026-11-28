import { Hono } from 'hono';
import { CloseSprintSchema, CreateSprintSchema, UpdateSprintSchema } from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { idParam, jsonBody } from '../../lib/http';
import * as sprints from './service';

export function sprintRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) => c.json(sprints.list(db)));
  r.post('/', async (c) =>
    c.json(sprints.create(db, parseOrThrow(CreateSprintSchema, await jsonBody(c))), 201),
  );
  r.get('/:id', (c) => c.json(sprints.get(db, idParam(c))));
  r.patch('/:id', async (c) =>
    c.json(sprints.update(db, idParam(c), parseOrThrow(UpdateSprintSchema, await jsonBody(c)))),
  );
  r.post('/:id/start', (c) => c.json(sprints.start(db, idParam(c))));
  r.post('/:id/close', async (c) => {
    const { moveTo } = parseOrThrow(CloseSprintSchema, await jsonBody(c));
    return c.json(sprints.close(db, idParam(c), moveTo));
  });
  r.delete('/:id', (c) => {
    sprints.remove(db, idParam(c));
    return c.body(null, 204);
  });
  return r;
}
