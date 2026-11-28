import { Hono } from 'hono';
import type { Db } from './db/client';

export function apiRoutes(_db: Db) {
  const api = new Hono();
  api.get('/health', (c) => c.json({ ok: true }));
  return api;
}
