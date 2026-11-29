import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { createTestDb } from './db/client';

const app = createApp({ db: createTestDb() });

describe('app core', () => {
  it('serves health', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
  });

  it('returns 404 envelope for unknown api routes', async () => {
    const res = await app.request('/api/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'not_found' } });
  });

  it('rejects non-local Host headers (DNS rebinding)', async () => {
    const res = await app.request('/api/health', { headers: { host: 'evil.example:4317' } });
    expect(res.status).toBe(403);
  });

  it('rejects cross-origin writes', async () => {
    const res = await app.request('/api/health', {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
    });
    expect(res.status).toBe(403);
  });

  it('rejects non-JSON bodies on writes', async () => {
    const res = await app.request('/api/health', {
      method: 'POST',
      headers: { 'content-type': 'text/plain', 'content-length': '2' },
      body: 'hi',
    });
    expect(res.status).toBe(415);
  });
});

// PLAN-7: a rebuild of the web app while the server runs must not leave a blank page.
describe('static web app', () => {
  let dir: string;
  let web: ReturnType<typeof createApp>;
  const writeIndex = (js: string) =>
    fs.writeFileSync(
      path.join(dir, 'index.html'),
      `<!doctype html><script type="module" src="/assets/${js}"></script>`,
    );

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-static-'));
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'assets', 'index-old.js'), 'console.log(1)');
    writeIndex('index-old.js');
    web = createApp({ db: createTestDb(), staticDir: dir });
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('serves existing assets', async () => {
    const res = await web.request('/assets/index-old.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
  });

  it('404s a missing asset instead of answering with the HTML page', async () => {
    const res = await web.request('/assets/index-gone.js');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type') ?? '').not.toContain('text/html');
  });

  it('serves the current index.html after a rebuild replaces it', async () => {
    expect(await (await web.request('/today')).text()).toContain('index-old.js');
    fs.writeFileSync(path.join(dir, 'assets', 'index-new.js'), 'console.log(2)');
    writeIndex('index-new.js');
    const res = await web.request('/today');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('index-new.js');
  });

  it('falls back to the last good index.html while a rebuild has removed it', async () => {
    await web.request('/today');
    fs.rmSync(path.join(dir, 'index.html'));
    const res = await web.request('/p/PLAN');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('index-old.js');
  });

  it('tells the browser to revalidate the page shell', async () => {
    const res = await web.request('/today');
    expect(res.headers.get('cache-control')).toBe('no-cache');
  });
});
