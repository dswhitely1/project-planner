import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { isRemoteWindow, openRemoteWindow } from './remote-window';

describe('remote-change window', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('closes as soon as this tab writes, so its own changes never count as remote', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    );
    openRemoteWindow();
    await api.labels.list();
    expect(isRemoteWindow()).toBe(true);
    await api.labels.create({ name: 'mine' });
    expect(isRemoteWindow()).toBe(false);
  });
});
