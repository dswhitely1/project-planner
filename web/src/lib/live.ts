import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { CLIENT_ID } from './client-id';
import { invalidateIssues } from './queries';

/**
 * Realtime updates (ADR-011): listen to the server's change hints and refetch what they
 * touch. Events carry no data; React Query refetches through the normal queries.
 */

/** How long after another client's change adopted server order counts as "remote". */
export const REMOTE_WINDOW_MS = 3000;
const COALESCE_MS = 100;

let remoteUntil = 0;
/** True shortly after a change made somewhere else (Claude, another tab, a script). */
export const isRemoteWindow = () => Date.now() < remoteUntil;

/** Queries each scope touches besides the issue family (`invalidateIssues`). */
const EXTRA: Record<string, readonly string[]> = {
  issues: [],
  comments: [],
  sprints: ['sprints'],
  labels: ['labels'],
  statuses: ['statuses'],
  projects: ['projects', 'statuses'],
  filters: ['filters'],
};
const TOUCHES_ISSUES = new Set(['issues', 'comments', 'sprints', 'labels', 'statuses', 'projects']);

export interface LiveOptions {
  EventSourceImpl?: typeof EventSource;
  clientId?: string;
}

/** Opens the change stream; returns a function that closes it. */
export function connectLive(
  qc: QueryClient,
  { EventSourceImpl = EventSource, clientId = CLIENT_ID }: LiveOptions = {},
): () => void {
  const es = new EventSourceImpl('/api/events');
  let pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let connectedBefore = false;

  const flush = () => {
    timer = undefined;
    const scopes = pending;
    pending = new Set();
    const extra = new Set<string>();
    let issues = false;
    for (const s of scopes) {
      if (TOUCHES_ISSUES.has(s)) issues = true;
      for (const k of EXTRA[s] ?? []) extra.add(k);
    }
    if (issues) invalidateIssues(qc);
    for (const k of extra) void qc.invalidateQueries({ queryKey: [k] });
  };

  es.addEventListener('change', (e) => {
    let evt: { scope?: unknown; client?: unknown };
    try {
      evt = JSON.parse((e as MessageEvent<string>).data) as typeof evt;
    } catch {
      return;
    }
    if (typeof evt?.scope !== 'string' || !Object.hasOwn(EXTRA, evt.scope)) return;
    if (evt.client !== clientId) remoteUntil = Date.now() + REMOTE_WINDOW_MS;
    pending.add(evt.scope);
    timer ??= setTimeout(flush, COALESCE_MS);
  });

  // After a reconnect we may have missed events: refetch everything once.
  es.addEventListener('ready', () => {
    if (connectedBefore) void qc.invalidateQueries();
    connectedBefore = true;
  });

  return () => {
    clearTimeout(timer);
    es.close();
  };
}

/** Mount once (in Layout) to keep every open view live. */
export function useLiveUpdates() {
  const qc = useQueryClient();
  useEffect(() => connectLive(qc), [qc]);
}
