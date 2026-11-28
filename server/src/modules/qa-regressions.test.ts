/** Regressions for the Phase 5 QA review findings. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Issue, IssueCriteria, Project, Status } from '@planner/shared';
import { sprints } from '../db/schema';
import { setup, type Ctx } from '../test/helpers';
import * as issues from './issues/service';
import { listIssues } from './search/service';

let t: Ctx;
let p: Project;
let sts: Status[];
const DONE = 2;
beforeEach(async () => {
  t = setup();
  p = (await t.call<Project>('POST', '/projects', { key: 'HOME', name: 'Home' })).body;
  sts = (await t.call<Status[]>('GET', `/projects/${p.id}/statuses`)).body;
});
const mk = (extra: Partial<Parameters<typeof issues.create>[1]> = {}) =>
  issues.create(t.db, { projectId: p.id, title: 'x', ...extra });
const sprint = (state: 'planned' | 'active' | 'closed', name: string = state) =>
  t.db.insert(sprints).values({ name, state }).returning().get();

describe('QA-1: lists are not silently capped', () => {
  it('returns every issue (newest included) unless a limit is asked for', () => {
    for (let i = 0; i < 520; i++) mk({ title: `t${i}` });
    const all = listIssues(t.db, {});
    expect(all).toHaveLength(520);
    expect(all.at(-1)!.title).toBe('t519');
    expect(listIssues(t.db, { limit: 10 })).toHaveLength(10);
  });

  it('doneSince keeps open issues and only recently completed done ones', async () => {
    const open = mk({ title: 'open' });
    const done = mk({ title: 'done', statusId: sts[DONE]!.id });
    t.db.$client
      .prepare('UPDATE issues SET completed_at = ? WHERE id = ?')
      .run('2020-01-01T00:00:00.000Z', done.id);
    const recent = mk({ title: 'recent', statusId: sts[DONE]!.id });
    const titles = (c: IssueCriteria) =>
      listIssues(t.db, c)
        .map((i) => i.title)
        .sort();
    expect(titles({ doneSince: '2026-01-01T00:00:00.000Z' })).toEqual(['open', 'recent']);
    void open;
    void recent;
  });
});

describe('QA-2: closed sprints are read-only', () => {
  it('done issues cannot leave a closed sprint; unfinished ones can', async () => {
    const closed = sprint('closed');
    const done = mk({ statusId: sts[DONE]!.id });
    const open = mk();
    t.db.$client
      .prepare('UPDATE issues SET sprint_id = ? WHERE id IN (?, ?)')
      .run(closed.id, done.id, open.id);
    expect((await t.call('POST', `/issues/${done.id}/move`, { sprintId: null })).status).toBe(409);
    expect((await t.call('PATCH', `/issues/${open.id}`, { sprintId: null })).status).toBe(200);
    // Reopening a done issue in a closed sprint is allowed; then it may leave.
    expect((await t.call('PATCH', `/issues/${done.id}`, { statusId: sts[0]!.id })).status).toBe(
      200,
    );
    expect((await t.call('PATCH', `/issues/${done.id}`, { sprintId: null })).status).toBe(200);
  });

  it('cannot create a subtask under a parent in a closed sprint', async () => {
    const closed = sprint('closed');
    const parent = mk({ statusId: sts[DONE]!.id });
    t.db.$client.prepare('UPDATE issues SET sprint_id = ? WHERE id = ?').run(closed.id, parent.id);
    const res = await t.call('POST', '/issues', {
      projectId: p.id,
      title: 's',
      type: 'subtask',
      parentId: parent.id,
    });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code: 'sprint_closed' } });
  });

  it('cannot reparent a subtask under a parent in a closed sprint', async () => {
    const closed = sprint('closed');
    const a = mk();
    const b = mk({ statusId: sts[DONE]!.id });
    t.db.$client.prepare('UPDATE issues SET sprint_id = ? WHERE id = ?').run(closed.id, b.id);
    const sub = mk({ type: 'subtask', parentId: a.id });
    expect((await t.call('PATCH', `/issues/${sub.id}`, { parentId: b.id })).status).toBe(409);
  });
});

describe('QA-3: closing a sprint accounts for subtasks', () => {
  it('a done parent with an open subtask moves (with all its subtasks)', async () => {
    const s1 = sprint('planned', 's1');
    const s2 = sprint('planned', 's2');
    const doneParent = mk({ sprintId: s1.id, statusId: sts[DONE]!.id });
    const openSub = mk({ type: 'subtask', parentId: doneParent.id });
    const allDone = mk({ sprintId: s1.id, statusId: sts[DONE]!.id });
    const doneSub = mk({ type: 'subtask', parentId: allDone.id, statusId: sts[DONE]!.id });
    await t.call('POST', `/sprints/${s1.id}/start`);
    const res = await t.call<{ moved: number }>('POST', `/sprints/${s1.id}/close`, {
      moveTo: s2.id,
    });
    expect(res.body.moved).toBe(1);
    const get = (i: Issue) => issues.get(t.db, i.id).sprintId;
    expect([get(doneParent), get(openSub)]).toEqual([s2.id, s2.id]);
    expect([get(allDone), get(doneSub)]).toEqual([s1.id, s1.id]);
  });
});
