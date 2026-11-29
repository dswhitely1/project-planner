import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { createTestDb } from '../db/client';
import { createEventBus, scopeOf, type ChangeEvent } from './events';

describe('event bus', () => {
  it('delivers published events to subscribers until they unsubscribe', () => {
    const bus = createEventBus();
    const got: ChangeEvent[] = [];
    const off = bus.subscribe((e) => got.push(e));
    expect(bus.size()).toBe(1);
    bus.publish({ scope: 'issues', actor: 'user', client: null });
    off();
    bus.publish({ scope: 'labels', actor: 'user', client: null });
    expect(got).toEqual([{ scope: 'issues', actor: 'user', client: null }]);
    expect(bus.size()).toBe(0);
  });

  it('keeps delivering when one subscriber throws', () => {
    const bus = createEventBus();
    const got: string[] = [];
    bus.subscribe(() => {
      throw new Error('boom');
    });
    bus.subscribe((e) => got.push(e.scope));
    bus.publish({ scope: 'issues', actor: 'user', client: null });
    expect(got).toEqual(['issues']);
  });
});

describe('scopeOf', () => {
  it.each([
    ['/api/issues', 'issues'],
    ['/api/issues/12/move', 'issues'],
    ['/api/issues/12/comments', 'comments'],
    ['/api/comments/3', 'comments'],
    ['/api/projects/1/archive', 'projects'],
    ['/api/projects/1/statuses', 'statuses'],
    ['/api/projects/1/statuses/reorder', 'statuses'],
    ['/api/statuses/4', 'statuses'],
    ['/api/sprints/2/close', 'sprints'],
    ['/api/labels/5', 'labels'],
    ['/api/filters/reorder', 'filters'],
    ['/api/health', null],
    ['/api/nope', null],
  ])('%s → %s', (p, scope) => {
    expect(scopeOf(p)).toBe(scope);
  });
});

function setup() {
  const events = createEventBus();
  const got: ChangeEvent[] = [];
  events.subscribe((e) => got.push(e));
  const app = createApp({ db: createTestDb(), events });
  const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
    app.request(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  return { app, events, got, post };
}

describe('change publishing', () => {
  it('publishes one event per successful write, with actor and client', async () => {
    const { got, post } = setup();
    expect((await post('/api/projects', { key: 'EV', name: 'Events' })).status).toBe(201);
    expect(
      (
        await post(
          '/api/labels',
          { name: 'live' },
          { 'x-planner-actor': 'claude', 'x-planner-client': 'tab-1' },
        )
      ).status,
    ).toBe(201);
    expect(got).toEqual([
      { scope: 'projects', actor: 'user', client: null },
      { scope: 'labels', actor: 'claude', client: 'tab-1' },
    ]);
  });

  it('does not publish for reads or failed writes', async () => {
    const { app, got, post } = setup();
    await app.request('/api/projects');
    expect((await post('/api/projects', { key: '1' })).status).toBe(400);
    expect((await post('/api/nope', {})).status).toBe(404);
    expect(got).toEqual([]);
  });

  it('rejects an invalid X-Planner-Client header without publishing', async () => {
    const { got, post } = setup();
    const res = await post('/api/labels', { name: 'x' }, { 'x-planner-client': 'bad id!' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'invalid_client' } });
    expect(got).toEqual([]);
  });
});

describe('GET /api/events', () => {
  async function read(reader: ReadableStreamDefaultReader<Uint8Array>, until: string) {
    const dec = new TextDecoder();
    let text = '';
    while (!text.includes(until)) {
      const { value, done } = await reader.read();
      if (done) break;
      text += dec.decode(value);
    }
    return text;
  }

  it('streams ready, then change events, and unsubscribes when the client goes away', async () => {
    const { app, events, post } = setup();
    const res = await app.request('/api/events');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    const reader = res.body!.getReader();

    const hello = await read(reader, 'event: ready');
    expect(hello).toContain('retry: 2000');
    expect(events.size()).toBe(2); // the test's own subscriber + this stream

    await post('/api/labels', { name: 'streamed' }, { 'x-planner-actor': 'claude' });
    const change = await read(reader, 'event: change');
    expect(change).toContain('data: {"scope":"labels","actor":"claude","client":null}');

    await reader.cancel();
    await new Promise((r) => setTimeout(r, 20));
    expect(events.size()).toBe(1);
  });
});
