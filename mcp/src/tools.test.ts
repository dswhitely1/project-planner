/**
 * End-to-end tool tests: a real MCP client ↔ the MCP server (in-memory transport)
 * ↔ the real planner HTTP server on a random port (not app.request), so transport
 * behaviour matches production.
 */
import { serve, type ServerType } from '@hono/node-server';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { AddressInfo } from 'node:net';
import { toLocalDate, addDays } from '@planner/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../server/src/app';
import { createTestDb } from '../../server/src/db/client';
import { createServer } from './server';

let http: ServerType;
let baseUrl: string;
let client: Client;

async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await res.text();
  return (t ? JSON.parse(t) : null) as T;
}

async function call(name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as {
    content: { type: string; text: string }[];
    isError?: boolean;
  };
  return { text: r.content.map((c) => c.text).join('\n'), isError: r.isError ?? false };
}

async function connect(url: string) {
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const c = new Client({ name: 'test', version: '0' });
  await Promise.all([createServer(url).connect(serverT), c.connect(clientT)]);
  return c;
}

beforeEach(async () => {
  const app = createApp({ db: createTestDb() });
  http = await new Promise<ServerType>((resolve) => {
    const s = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 }, () => resolve(s));
  });
  baseUrl = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  client = await connect(baseUrl);
  await api('POST', '/projects', { key: 'HOME', name: 'Home' });
  await api('POST', '/labels', { name: 'errand' });
});
afterEach(async () => {
  await client.close();
  await new Promise((r) => http.close(r));
});

describe('planner MCP server', () => {
  it('exposes the expected tools with read/write annotations and no delete tools', async () => {
    const { tools } = await client.listTools();
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(Object.keys(byName).sort()).toEqual([
      'add_comment',
      'create_issue',
      'get_issue',
      'list_projects',
      'move_issue',
      'search_issues',
      'today',
      'update_issue',
    ]);
    for (const n of ['today', 'search_issues', 'get_issue', 'list_projects']) {
      expect(byName[n]!.annotations?.readOnlyHint, n).toBe(true);
    }
    for (const n of ['create_issue', 'update_issue', 'move_issue', 'add_comment']) {
      expect(byName[n]!.annotations?.readOnlyHint, n).toBe(false);
      expect(byName[n]!.annotations?.destructiveHint, n).toBe(false);
    }
    expect(tools.some((t) => /delete|remove/.test(t.name))).toBe(false);
  });

  it('works the full issue lifecycle by key and name', async () => {
    const today = toLocalDate(new Date());
    const created = await call('create_issue', {
      project: 'home',
      title: 'Fix the gate',
      type: 'bug',
      priority: 'high',
      labels: ['Errand'],
      plannedDate: today,
    });
    expect(created.isError).toBe(false);
    expect(created.text).toContain('Created HOME-1 [bug] Fix the gate — To Do · high');
    expect(created.text).toContain('#errand');

    expect((await call('today')).text).toMatch(
      /Planned for today \(1\)\n- HOME-1 \[bug\] Fix the gate/,
    );

    expect((await call('move_issue', { key: 'HOME-1', status: 'in progress' })).text).toBe(
      'HOME-1: To Do → In Progress',
    );
    expect((await call('move_issue', { key: 'home-1', status: 'done' })).text).toBe(
      'HOME-1: In Progress → Done',
    );

    await call('add_comment', { key: 'HOME-1', body: 'Fixed in abc123; tests pass.' });
    await call('update_issue', { key: 'HOME-1', plannedDate: null, estimate: 2 });

    const detail = (await call('get_issue', { key: 'HOME-1' })).text;
    expect(detail).toContain('Done · high');
    expect(detail).toContain('2 pts');
    expect(detail).not.toContain('planned ');
    expect(detail).toMatch(/\[claude\]: Fixed in abc123; tests pass\./);
    expect(detail).not.toContain('**[Claude]**');
    expect(detail).toMatch(/\[claude\] (moved|changed) status: In Progress → Done/);
    expect(detail).toMatch(/\[claude\] created/);

    // Every change went through the API, so it's in the activity log.
    const issue = await api<{ id: number }>('GET', '/issues/HOME-1');
    const kinds = (
      await api<{ kind: string; field: string | null }[]>('GET', `/issues/${issue.id}/activity`)
    ).map((a) => `${a.kind}:${a.field ?? ''}`);
    expect(kinds).toEqual(
      expect.arrayContaining([
        'created:',
        'field_changed:status',
        'commented:',
        'field_changed:estimate',
      ]),
    );

    // ADR-009: everything done through MCP is attributed to Claude; browser edits to the user.
    const actors = async () =>
      (await api<{ actor: string }[]>('GET', `/issues/${issue.id}/activity`)).map((a) => a.actor);
    expect(new Set(await actors())).toEqual(new Set(['claude']));
    await api('PATCH', `/issues/${issue.id}`, { priority: 'low' }); // no header, like the browser
    expect((await actors()).at(-1)).toBe('user');
  });

  it('searches with filters and resolves sprints/parents by name', async () => {
    await api('POST', '/sprints', { name: 'Week 49' });
    await call('create_issue', { project: 'HOME', title: 'Big epic', type: 'epic' });
    await call('create_issue', {
      project: 'HOME',
      title: 'Paint fence',
      type: 'story',
      parent: 'HOME-1',
      sprint: 'Week 49',
    });
    await call('create_issue', {
      project: 'HOME',
      title: 'Buy paint',
      type: 'subtask',
      parent: 'HOME-2',
    });
    await call('create_issue', { project: 'HOME', title: 'Unrelated', status: 'done' });

    const open = (await call('search_issues', { status: 'open' })).text;
    expect(open).toMatch(/^3 issue\(s\)/);
    expect(open).not.toContain('Unrelated');
    expect((await call('search_issues', { text: 'paint', sprint: 'Week 49' })).text).toContain(
      'HOME-2',
    );
    expect((await call('search_issues', { types: ['subtask'] })).text).toContain(
      'Buy paint — To Do · medium · sprint: Week 49 · parent HOME-2',
    );

    const epic = (await call('get_issue', { key: 'HOME-1' })).text;
    expect(epic).toContain('Issues in this epic (1)');
    expect(epic).toContain('HOME-2 [story] Paint fence');
  });

  it('lists projects, statuses, labels and sprints', async () => {
    await api('POST', '/sprints', { name: 'Week 49' });
    const t = (await call('list_projects')).text;
    expect(t).toContain(
      'HOME: Home — statuses: To Do (todo), In Progress (in_progress), Done (done)',
    );
    expect(t).toContain('Labels: errand');
    expect(t).toContain('Open sprints: Week 49 (planned)');
  });

  it('shows upcoming work in today', async () => {
    const today = toLocalDate(new Date());
    await call('create_issue', {
      project: 'HOME',
      title: 'Renew passport',
      dueDate: addDays(today, 2),
    });
    const t = (await call('today', { date: today })).text;
    expect(t).toContain('Upcoming, next 7 days (1)');
    expect(t).toContain(`### ${addDays(today, 2)}`);
  });

  it('returns helpful tool errors instead of crashing', async () => {
    const unknownProject = await call('create_issue', { project: 'NOPE', title: 'x' });
    expect(unknownProject.isError).toBe(true);
    expect(unknownProject.text).toContain('Projects: HOME');

    await call('create_issue', { project: 'HOME', title: 'x' });
    const badStatus = await call('move_issue', { key: 'HOME-1', status: 'Blocked' });
    expect(badStatus.isError).toBe(true);
    expect(badStatus.text).toContain(
      'Statuses: To Do (todo), In Progress (in_progress), Done (done)',
    );

    const rule = await call('create_issue', { project: 'HOME', title: 'orphan', type: 'subtask' });
    expect(rule.isError).toBe(true);
    expect(rule.text).toContain('must have a parent');

    const missing = await call('get_issue', { key: 'HOME-99' });
    expect(missing).toEqual({ text: 'Issue not found', isError: true });

    const nothing = await call('update_issue', { key: 'HOME-1' });
    expect(nothing.isError).toBe(true);
  });

  it('says how to start the planner when it is not running', async () => {
    const down = await connect('http://127.0.0.1:9'); // nothing listens on port 9
    const r = (await down.callTool({ name: 'today', arguments: {} })) as {
      content: { text: string }[];
      isError?: boolean;
    };
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toMatch(
      /isn't reachable at http:\/\/127\.0\.0\.1:9\. Start it with `npm start`/,
    );
    await down.close();
  });
});
