import { beforeEach, describe, expect, it } from 'vitest';
import type { Activity, Issue, Project } from '@planner/shared';
import { setup, type Ctx } from '../test/helpers';
import * as issues from '../modules/issues/service';
import { currentActor, runAsActor } from './actor';

let t: Ctx;
let p: Project;
beforeEach(async () => {
  t = setup();
  p = (await t.call<Project>('POST', '/projects', { key: 'HOME', name: 'Home' })).body;
});

const req = async <T>(method: string, path: string, body?: unknown, actor?: string) => {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (actor !== undefined) headers['x-planner-actor'] = actor;
  const res = await t.app.request(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
};
const history = async (id: number) =>
  (await req<Activity[]>('GET', `/issues/${id}/activity`)).body.map((a) => `${a.kind}:${a.actor}`);

describe('activity actor (ADR-009)', () => {
  it('defaults to "user" when no header is sent', async () => {
    const i = (await req<Issue>('POST', '/issues', { projectId: p.id, title: 'x' })).body;
    expect(await history(i.id)).toEqual(['created:user']);
  });

  it('records the X-Planner-Actor header on every kind of change', async () => {
    const i = (await req<Issue>('POST', '/issues', { projectId: p.id, title: 'x' }, 'claude')).body;
    await req('PATCH', `/issues/${i.id}`, { title: 'y' }, 'claude');
    await req(
      'POST',
      `/issues/${i.id}/move`,
      { prevId: null, nextId: null, statusId: i.statusId + 1 },
      'claude',
    );
    await req('POST', `/issues/${i.id}/comments`, { body: 'hi' }, 'claude');
    await req('PATCH', `/issues/${i.id}`, { priority: 'high' }); // the user, via the UI
    expect(await history(i.id)).toEqual([
      'created:claude',
      'field_changed:claude',
      'moved:claude',
      'commented:claude',
      'field_changed:user',
    ]);
  });

  it('attributes cascaded activity (sprint close) to the caller', async () => {
    const s = (await req<{ id: number }>('POST', '/sprints', { name: 's' })).body;
    const i = (await req<Issue>('POST', '/issues', { projectId: p.id, title: 'x', sprintId: s.id }))
      .body;
    await req('POST', `/sprints/${s.id}/start`);
    await req('POST', `/sprints/${s.id}/close`, { moveTo: null }, 'claude');
    expect((await history(i.id)).at(-1)).toBe('field_changed:claude');
  });

  it('rejects malformed actor values with 400 and writes nothing', async () => {
    for (const bad of ['Claude', 'a b', 'x'.repeat(33), '', '../etc']) {
      const r = await req('POST', '/issues', { projectId: p.id, title: 'x' }, bad);
      expect(r.status, JSON.stringify(bad)).toBe(400);
    }
    expect((await req<Issue[]>('GET', '/issues')).body).toHaveLength(0);
  });

  it('runAsActor scopes the actor for direct service calls', () => {
    expect(currentActor()).toBe('user');
    const i = runAsActor('script', () => issues.create(t.db, { projectId: p.id, title: 'x' }));
    expect(currentActor()).toBe('user');
    return history(i.id).then((h) => expect(h).toEqual(['created:script']));
  });
});
