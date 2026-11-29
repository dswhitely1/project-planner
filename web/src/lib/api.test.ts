import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { CLIENT_ID } from './client-id';

describe('api client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('identifies this tab with X-Planner-Client on every request (ADR-011)', async () => {
    const fetchMock = vi.fn(async () => new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await api.labels.list();
    await api.labels.create({ name: 'x' }).catch(() => {});
    for (const call of fetchMock.mock.calls as unknown as [string, RequestInit][]) {
      expect((call[1].headers as Record<string, string>)['x-planner-client']).toBe(CLIENT_ID);
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('uses an id the server accepts', () => {
    expect(CLIENT_ID).toMatch(/^[A-Za-z0-9-]{1,64}$/);
  });
});
