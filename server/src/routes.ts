import { Hono } from 'hono';
import type { Db } from './db/client';
import { issueRoutes } from './modules/issues/routes';
import { labelRoutes } from './modules/labels/routes';
import { projectRoutes } from './modules/projects/routes';
import { searchRoutes } from './modules/search/routes';
import { sprintRoutes } from './modules/sprints/routes';
import { statusRoutes } from './modules/statuses/routes';

export function apiRoutes(db: Db) {
  const api = new Hono();
  api.get('/health', (c) => c.json({ ok: true }));
  api.route('/projects', projectRoutes(db));
  api.route('/statuses', statusRoutes(db));
  api.route('/labels', labelRoutes(db));
  api.route('/issues', issueRoutes(db));
  api.route('/search', searchRoutes(db));
  api.route('/sprints', sprintRoutes(db));
  return api;
}
