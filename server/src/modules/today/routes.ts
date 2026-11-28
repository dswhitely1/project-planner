import { Hono } from 'hono';
import { z } from 'zod';
import { zLocalDate } from '@planner/shared';
import type { Db } from '../../db/client';
import { parseOrThrow } from '../../lib/errors';
import { getToday } from './service';

export function todayRoutes(db: Db) {
  const r = new Hono();
  r.get('/', (c) => {
    const { date } = parseOrThrow(z.object({ date: zLocalDate }), { date: c.req.query('date') });
    return c.json(getToday(db, date));
  });
  return r;
}
