/**
 * Contract checks against the real Node server (not Hono's in-process
 * app.request), where request bodies and headers behave like in a browser.
 */
import { expect, test } from '@playwright/test';
import { apiIssue, apiProject, uniqueKey } from './helpers';

test('bodiless DELETE and POST requests work on the real server', async ({ request }) => {
  const p = await apiProject(request, uniqueKey('AP'));
  const issue = await apiIssue(request, { projectId: p.id, title: 'to delete' });
  const sprint = (await (await request.post('/api/sprints', { data: { name: 'tmp' } })).json()) as {
    id: number;
  };
  expect((await request.delete(`/api/issues/${issue.id}`)).status()).toBe(204);
  expect((await request.delete(`/api/sprints/${sprint.id}`)).status()).toBe(204);
  expect((await request.post(`/api/projects/${p.id}/archive`)).status()).toBe(200);
  // Browser-style fetch from the app's own origin.
  const res = await request.fetch(`/api/projects/${p.id}/unarchive`, {
    method: 'POST',
    headers: { origin: 'http://127.0.0.1:4318' },
  });
  expect(res.status()).toBe(200);
});

test('a missing asset is a 404, not the HTML page (PLAN-7)', async ({ request }) => {
  const res = await request.get('/assets/index-does-not-exist.js');
  expect(res.status()).toBe(404);
  expect(res.headers()['content-type'] ?? '').not.toContain('text/html');
  const page = await request.get('/today');
  expect(page.headers()['cache-control']).toBe('no-cache');
});

test('non-JSON bodies are still rejected', async ({ request }) => {
  const res = await request.post('/api/projects', {
    headers: { 'content-type': 'text/plain' },
    data: 'key=AB&name=x',
  });
  expect(res.status()).toBe(415);
});

test('GET /api/events streams change hints from the real server (ADR-011)', async ({
  request,
  baseURL,
}) => {
  const ctrl = new AbortController();
  const res = await fetch(`${baseURL}/api/events`, { signal: ctrl.signal });
  try {
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let text = '';
    const readUntil = async (s: string) => {
      while (!text.includes(s)) {
        const { value, done } = await reader.read();
        if (done) throw new Error(`stream ended before "${s}"; got: ${text}`);
        text += dec.decode(value, { stream: true });
      }
    };
    await readUntil('event: ready');

    const p = await apiProject(request, uniqueKey('EV'));
    await request.post('/api/issues', {
      data: { projectId: p.id, title: 'streamed' },
      headers: { 'x-planner-actor': 'claude' },
    });
    await readUntil('"scope":"issues"');
    expect(text).toContain('data: {"scope":"projects","actor":"user","client":null}');
    expect(text).toContain('data: {"scope":"issues","actor":"claude","client":null}');
  } finally {
    ctrl.abort();
  }
});
