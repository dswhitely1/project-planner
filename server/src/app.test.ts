import { describe, expect, it } from 'vitest';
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
