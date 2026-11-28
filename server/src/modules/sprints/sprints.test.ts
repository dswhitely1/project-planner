import { beforeEach, describe, expect, it } from 'vitest';
import type { Issue, Project, Sprint, Status } from '@planner/shared';
import { setup, type Ctx } from '../../test/helpers';
import * as issues from '../issues/service';

let t: Ctx;
let p: Project;
let sts: Status[];
beforeEach(async () => {
  t = setup();
  p = (await t.call<Project>('POST', '/projects', { key: 'HOME', name: 'Home' })).body;
  sts = (await t.call<Status[]>('GET', `/projects/${p.id}/statuses`)).body;
});
const newSprint = async (name = 'W48', extra = {}) =>
  (await t.call<Sprint>('POST', '/sprints', { name, ...extra })).body;
const mk = (extra: Partial<Parameters<typeof issues.create>[1]> = {}) =>
  issues.create(t.db, { projectId: p.id, title: 'x', ...extra });

describe('sprint lifecycle', () => {
  it('creates planned, starts, and closes', async () => {
    const s = await newSprint();
    expect(s.state).toBe('planned');
    expect((await t.call<Sprint>('POST', `/sprints/${s.id}/start`)).body.state).toBe('active');
    const closed = await t.call<{ sprint: Sprint }>('POST', `/sprints/${s.id}/close`, {
      moveTo: null,
    });
    expect(closed.body.sprint.state).toBe('closed');
  });

  it('validates date order', async () => {
    const res = await t.call('POST', '/sprints', {
      name: 'x',
      startDate: '2026-12-07',
      endDate: '2026-12-01',
    });
    expect(res.status).toBe(400);
    const s = await newSprint('y', { startDate: '2026-12-01' });
    expect((await t.call('PATCH', `/sprints/${s.id}`, { endDate: '2026-11-01' })).status).toBe(400);
  });

  it('allows only one active sprint', async () => {
    const a = await newSprint('a');
    const b = await newSprint('b');
    await t.call('POST', `/sprints/${a.id}/start`);
    const res = await t.call('POST', `/sprints/${b.id}/start`);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code: 'sprint_already_active' } });
  });

  it('cannot start a non-planned or close a non-active sprint', async () => {
    const s = await newSprint();
    expect((await t.call('POST', `/sprints/${s.id}/close`, { moveTo: null })).status).toBe(409);
    await t.call('POST', `/sprints/${s.id}/start`);
    expect((await t.call('POST', `/sprints/${s.id}/start`)).status).toBe(409);
  });

  it('makes closed sprints read-only', async () => {
    const s = await newSprint();
    await t.call('POST', `/sprints/${s.id}/start`);
    await t.call('POST', `/sprints/${s.id}/close`, { moveTo: null });
    expect((await t.call('PATCH', `/sprints/${s.id}`, { name: 'z' })).status).toBe(409);
  });

  it('lists active, then planned, then closed', async () => {
    const a = await newSprint('a');
    const b = await newSprint('b');
    const c = await newSprint('c');
    await t.call('POST', `/sprints/${a.id}/start`);
    await t.call('POST', `/sprints/${a.id}/close`, { moveTo: null });
    await t.call('POST', `/sprints/${c.id}/start`);
    const list = (await t.call<Sprint[]>('GET', '/sprints')).body;
    expect(list.map((s) => s.name)).toEqual(['c', 'b', 'a']);
    void b;
  });
});

describe('closing with unfinished work', () => {
  it('moves unfinished issues (and their subtasks) to the target; done stays', async () => {
    const s1 = await newSprint('s1');
    const s2 = await newSprint('s2');
    const open = mk({ sprintId: s1.id });
    const sub = mk({ type: 'subtask', parentId: open.id });
    const done = mk({ sprintId: s1.id, statusId: sts[2]!.id });
    await t.call('POST', `/sprints/${s1.id}/start`);
    const res = await t.call<{ moved: number }>('POST', `/sprints/${s1.id}/close`, {
      moveTo: s2.id,
    });
    expect(res.body.moved).toBe(1);
    expect(issues.get(t.db, open.id).sprintId).toBe(s2.id);
    expect(issues.get(t.db, sub.id).sprintId).toBe(s2.id);
    expect(issues.get(t.db, done.id).sprintId).toBe(s1.id);
  });

  it('moves unfinished issues to the backlog with moveTo null', async () => {
    const s1 = await newSprint();
    const open = mk({ sprintId: s1.id });
    await t.call('POST', `/sprints/${s1.id}/start`);
    await t.call('POST', `/sprints/${s1.id}/close`, { moveTo: null });
    expect(issues.get(t.db, open.id).sprintId).toBeNull();
  });

  it('rejects moving to itself or a non-planned sprint', async () => {
    const s1 = await newSprint('s1');
    await t.call('POST', `/sprints/${s1.id}/start`);
    expect((await t.call('POST', `/sprints/${s1.id}/close`, { moveTo: s1.id })).status).toBe(400);
    expect((await t.call('POST', `/sprints/${s1.id}/close`, { moveTo: 999 })).status).toBe(400);
  });
});

describe('deleting a planned sprint', () => {
  it('returns its issues to the backlog', async () => {
    const s = await newSprint();
    const i = mk({ sprintId: s.id });
    expect((await t.call('DELETE', `/sprints/${s.id}`)).status).toBe(204);
    expect(issues.get(t.db, i.id).sprintId).toBeNull();
    const list = (await t.call<Issue[]>('GET', '/issues')).body;
    expect(list).toHaveLength(1);
  });
});
