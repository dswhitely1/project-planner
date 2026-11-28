import { Hono } from 'hono';
import { IssueCriteriaSchema } from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { jsonQuery } from '../../lib/http';
import { listIssues } from './service';

export function searchRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) => {
    const raw = jsonQuery(c, 'criteria');
    const q = c.req.query('q');
    // `q` goes through the same schema (trim, 200-char limit) as criteria.text.
    const merged = q ? { ...(raw as object), text: q } : raw;
    return c.json(listIssues(db, parseOrThrow(IssueCriteriaSchema, merged)));
  });
  return r;
}
