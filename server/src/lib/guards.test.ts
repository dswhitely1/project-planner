import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { createTestDb } from '../db/client';
import { localOrigins } from './guards';

const app = createApp({ db: createTestDb(), allowedOrigins: localOrigins([4317, 5173]) });
const post = (headers: Record<string, string>, body = '{"key":"AB","name":"x"}') =>
  app.request('/api/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  });

describe('origin allowlist', () => {
  it('allows the app origin and the dev server', async () => {
    expect((await post({ origin: 'http://127.0.0.1:4317' })).status).toBe(201);
    expect(
      (await post({ origin: 'http://localhost:5173' }, '{"key":"CD","name":"y"}')).status,
    ).toBe(201);
  });

  it('rejects other localhost ports and look-alike hosts', async () => {
    for (const origin of [
      'http://localhost:8080',
      'http://127.0.0.1:3000',
      'http://localhost.evil.com:4317',
      'https://127.0.0.1:4317',
      'null',
    ]) {
      expect((await post({ origin })).status, origin).toBe(403);
    }
  });

  it('requires an exact application/json media type', async () => {
    expect(
      (await post({ 'content-type': 'application/json-evil', 'content-length': '24' })).status,
    ).toBe(415);
    expect(
      (await post({ 'content-type': 'application/json; charset=utf-8' }, '{"key":"EF","name":"z"}'))
        .status,
    ).toBe(201);
  });
});

describe('security headers', () => {
  it('sets CSP, anti-framing and nosniff on API responses', async () => {
    const res = await app.request('/api/health');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('content-security-policy')).toContain("img-src 'self' data:");
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('limits and input hardening', () => {
  it('rejects bodies over 1 MB with 413', async () => {
    const big = JSON.stringify({ key: 'GH', name: 'x'.repeat(1_100_000) });
    const res = await post({ 'content-length': String(big.length) }, big);
    expect(res.status).toBe(413);
  });

  it('handles control characters in search without a 500', async () => {
    expect((await app.request('/api/search?q=a%00b')).status).toBe(200);
    const c = encodeURIComponent(JSON.stringify({ text: 'a\u0000b\u001f' }));
    expect((await app.request(`/api/issues?criteria=${c}`)).status).toBe(200);
  });

  it('validates q through the criteria schema (length limit)', async () => {
    expect((await app.request(`/api/search?q=${'a'.repeat(201)}`)).status).toBe(400);
  });
});
