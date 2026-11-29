import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectLive, isRemoteWindow, REMOTE_WINDOW_MS } from './live';

type Listener = (e: MessageEvent) => void;

class FakeEventSource {
  static last: FakeEventSource | undefined;
  listeners = new Map<string, Listener[]>();
  closed = false;
  constructor(public url: string) {
    FakeEventSource.last = this;
  }
  addEventListener(type: string, fn: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  close() {
    this.closed = true;
  }
  emit(type: string, data = '') {
    for (const fn of this.listeners.get(type) ?? []) fn(new MessageEvent(type, { data }));
  }
  change(scope: string, client: string | null = null, actor = 'claude') {
    this.emit('change', JSON.stringify({ scope, actor, client }));
  }
}

function setup() {
  const qc = new QueryClient();
  const spy = vi.spyOn(qc, 'invalidateQueries');
  const close = connectLive(qc, {
    EventSourceImpl: FakeEventSource as unknown as typeof EventSource,
    clientId: 'me',
  });
  const es = FakeEventSource.last!;
  const keysInvalidated = () =>
    spy.mock.calls.map(([f]) => (f?.queryKey ? String(f.queryKey[0]) : '*')).sort();
  return { qc, spy, es, close, keysInvalidated };
}

const ISSUE_KEYS = ['activity', 'comments', 'issue', 'issues', 'search', 'today'];

describe('connectLive', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens /api/events and closes it on cleanup', () => {
    const { es, close } = setup();
    expect(es.url).toBe('/api/events');
    close();
    expect(es.closed).toBe(true);
  });

  it('coalesces a burst of events into one round of invalidations', () => {
    const { es, keysInvalidated } = setup();
    es.change('issues');
    es.change('issues');
    es.change('comments');
    expect(keysInvalidated()).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(keysInvalidated()).toEqual(ISSUE_KEYS);
  });

  it.each([
    ['filters', ['filters']],
    ['labels', [...ISSUE_KEYS, 'labels'].sort()],
    ['sprints', [...ISSUE_KEYS, 'sprints'].sort()],
    ['statuses', [...ISSUE_KEYS, 'statuses'].sort()],
    ['projects', [...ISSUE_KEYS, 'projects', 'statuses'].sort()],
  ])('maps %s to the right queries', (scope, expected) => {
    const { es, keysInvalidated } = setup();
    es.change(scope);
    vi.advanceTimersByTime(100);
    expect(keysInvalidated()).toEqual(expected);
  });

  it('ignores malformed events', () => {
    const { es, keysInvalidated } = setup();
    es.emit('change', 'not json');
    es.change('nonsense');
    vi.advanceTimersByTime(100);
    expect(keysInvalidated()).toEqual([]);
  });

  it('refetches everything when it reconnects, but not on the first connect', () => {
    const { es, spy } = setup();
    es.emit('ready');
    expect(spy).not.toHaveBeenCalled();
    es.emit('error');
    es.emit('ready');
    expect(spy).toHaveBeenCalledWith();
  });

  it('opens a remote-change window for other clients only', () => {
    const { es } = setup();
    vi.advanceTimersByTime(REMOTE_WINDOW_MS + 1); // let windows opened by earlier tests expire
    es.change('issues', 'me', 'user');
    expect(isRemoteWindow()).toBe(false);
    es.change('issues', null, 'claude');
    expect(isRemoteWindow()).toBe(true);
    vi.advanceTimersByTime(REMOTE_WINDOW_MS + 1);
    expect(isRemoteWindow()).toBe(false);
    es.change('issues', 'another-tab', 'user');
    expect(isRemoteWindow()).toBe(true);
  });
});
