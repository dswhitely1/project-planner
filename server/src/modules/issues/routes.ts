import { Hono } from 'hono';
import {
  IssueCriteriaSchema,
  MoveIssueSchema,
  UpdateIssueSchema,
  CreateIssueSchema,
} from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { idParam, jsonBody, jsonQuery } from '../../lib/http';
import * as activity from '../activity/service';
import { listIssues } from '../search/service';
import * as issues from './service';

export function issueRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) =>
    c.json(listIssues(db, parseOrThrow(IssueCriteriaSchema, jsonQuery(c, 'criteria')))),
  );
  r.post('/', async (c) =>
    c.json(issues.create(db, parseOrThrow(CreateIssueSchema, await jsonBody(c))), 201),
  );
  r.get('/:idOrKey', (c) => c.json(issues.getByIdOrKey(db, c.req.param('idOrKey'))));
  r.patch('/:id', async (c) =>
    c.json(issues.update(db, idParam(c), parseOrThrow(UpdateIssueSchema, await jsonBody(c)))),
  );
  r.post('/:id/move', async (c) =>
    c.json(issues.move(db, idParam(c), parseOrThrow(MoveIssueSchema, await jsonBody(c)))),
  );
  r.delete('/:id', (c) => {
    issues.remove(db, idParam(c));
    return c.body(null, 204);
  });
  r.get('/:id/activity', (c) => {
    const id = idParam(c);
    issues.getRow(db, id);
    return c.json(activity.listForIssue(db, id));
  });
  return r;
}
