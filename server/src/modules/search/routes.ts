import { Hono } from 'hono';
import { IssueCriteriaSchema } from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { jsonQuery } from '../../lib/http';
import { listIssues } from './service';

export function searchRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) => {
    const criteria = parseOrThrow(IssueCriteriaSchema, jsonQuery(c, 'criteria'));
    const q = c.req.query('q');
    return c.json(listIssues(db, q ? { ...criteria, text: q } : criteria));
  });
  return r;
}
