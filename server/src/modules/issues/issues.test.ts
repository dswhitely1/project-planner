import { beforeEach, describe, expect, it } from 'vitest';
import type { Activity, Issue, Project, Status } from '@planner/shared';
import { sprints } from '../../db/schema';
import { setup, type Ctx } from '../../test/helpers';
import * as issues from './service';

let t: Ctx;
let p: Project;
let sts: Status[];
const [TODO, DOING, DONE] = [0, 1, 2];

beforeEach(async () => {
  t = setup();
  p = (await t.call<Project>('POST', '/projects', { key: 'HOME', name: 'Home' })).body;
  sts = (await t.call<Status[]>('GET', `/projects/${p.id}/statuses`)).body;
});

const mk = (extra: Partial<Parameters<typeof issues.create>[1]> = {}) =>
  issues.create(t.db, { projectId: p.id, title: 'Issue', ...extra });
const activityOf = async (id: number) =>
  (await t.call<Activity[]>('GET', `/issues/${id}/activity`)).body;
const sprint = (state: 'planned' | 'active' | 'closed' = 'planned', name = 'S1') =>
  t.db.insert(sprints).values({ name, state }).returning().get();

describe('issue creation', () => {
  it('assigns sequential, never-reused keys', async () => {
    const a = await t.call<Issue>('POST', '/issues', { projectId: p.id, title: 'A' });
    expect(a.status).toBe(201);
    expect(a.body).toMatchObject({ key: 'HOME-1', seq: 1, type: 'task', priority: 'medium' });
    const b = mk();
    expect(b.key).toBe('HOME-2');
    await t.call('DELETE', `/issues/${b.id}`);
    expect(mk().key).toBe('HOME-3');
  });

  it('defaults to the first status and records a created activity', async () => {
    const i = mk();
    expect(i.statusId).toBe(sts[TODO]!.id);
    expect((await activityOf(i.id)).map((a) => a.kind)).toEqual(['created']);
  });

  it('sets completedAt when created in a done status', () => {
    expect(mk({ statusId: sts[DONE]!.id }).completedAt).not.toBeNull();
  });

  it('rejects a status from another project', async () => {
    const other = (await t.call<Project>('POST', '/projects', { key: 'WORK', name: 'W' })).body;
    const otherSts = (await t.call<Status[]>('GET', `/projects/${other.id}/statuses`)).body;
    const res = await t.call('POST', '/issues', {
      projectId: p.id,
      title: 'x',
      statusId: otherSts[0]!.id,
    });
    expect(res.status).toBe(400);
  });

  it('rejects creation in an archived project', async () => {
    await t.call('POST', `/projects/${p.id}/archive`);
    const res = await t.call('POST', '/issues', { projectId: p.id, title: 'x' });
    expect(res.status).toBe(409);
  });

  it('validates input', async () => {
    expect((await t.call('POST', '/issues', { projectId: p.id, title: '' })).status).toBe(400);
    expect(
      (await t.call('POST', '/issues', { projectId: p.id, title: 'x', dueDate: '2026-02-30' }))
        .status,
    ).toBe(400);
  });

  it('gets by key and 404s', async () => {
    mk();
    expect((await t.call('GET', '/issues/home-1')).status).toBe(200);
    expect((await t.call('GET', '/issues/HOME-99')).status).toBe(404);
  });
});

describe('hierarchy rules', () => {
  it('allows epic → story → subtask', () => {
    const epic = mk({ type: 'epic' });
    const story = mk({ type: 'story', parentId: epic.id });
    const sub = mk({ type: 'subtask', parentId: story.id });
    expect(sub.parentId).toBe(story.id);
  });

  it.each([
    ['epic', 'epic'],
    ['story', 'story'],
    ['subtask', 'epic'],
    ['subtask', 'subtask'],
  ] as const)('rejects a %s under a %s', async (child, parentType) => {
    let parent: Issue;
    if (parentType === 'subtask')
      parent = mk({ type: 'subtask', parentId: mk({ type: 'task' }).id });
    else parent = mk({ type: parentType });
    const res = await t.call('POST', '/issues', {
      projectId: p.id,
      title: 'x',
      type: child,
      parentId: parent.id,
    });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code: 'invalid_hierarchy' } });
  });

  it('requires subtasks to have a parent', async () => {
    const res = await t.call('POST', '/issues', { projectId: p.id, title: 'x', type: 'subtask' });
    expect(res.status).toBe(409);
  });

  it('rejects a parent in another project', async () => {
    const other = (await t.call<Project>('POST', '/projects', { key: 'WORK', name: 'W' })).body;
    const epic = issues.create(t.db, { projectId: other.id, title: 'e', type: 'epic' });
    const res = await t.call('POST', '/issues', { projectId: p.id, title: 'x', parentId: epic.id });
    expect(res.status).toBe(409);
  });

  it('rejects self-parenting', async () => {
    const epic = mk({ type: 'epic' });
    const story = mk({ type: 'story', parentId: epic.id });
    const res = await t.call('PATCH', `/issues/${story.id}`, { parentId: story.id });
    expect(res.status).toBe(409);
  });

  it('rejects type changes that invalidate children', async () => {
    const story = mk({ type: 'story' });
    mk({ type: 'subtask', parentId: story.id });
    const res = await t.call('PATCH', `/issues/${story.id}`, { type: 'epic' });
    expect(res.status).toBe(409);
    expect((await t.call('PATCH', `/issues/${story.id}`, { type: 'bug' })).status).toBe(200);
  });

  it('deleting an issue cascades subtasks; deleting an epic detaches children', async () => {
    const epic = mk({ type: 'epic' });
    const story = mk({ type: 'story', parentId: epic.id });
    const sub = mk({ type: 'subtask', parentId: story.id });
    await t.call('DELETE', `/issues/${epic.id}`);
    expect(issues.get(t.db, story.id).parentId).toBeNull();
    await t.call('DELETE', `/issues/${story.id}`);
    expect((await t.call('GET', `/issues/${sub.id}`)).status).toBe(404);
  });
});

describe('updates and activity', () => {
  it('logs field changes with resolved display values', async () => {
    const i = mk();
    await t.call('PATCH', `/issues/${i.id}`, {
      title: 'Renamed',
      priority: 'high',
      statusId: sts[DOING]!.id,
      plannedDate: '2026-11-28',
    });
    const changes = (await activityOf(i.id)).filter((a) => a.kind === 'field_changed');
    expect(changes.map((a) => [a.field, a.fromValue, a.toValue])).toEqual(
      expect.arrayContaining([
        ['title', 'Issue', 'Renamed'],
        ['priority', 'medium', 'high'],
        ['status', 'To Do', 'In Progress'],
        ['plannedDate', null, '2026-11-28'],
      ]),
    );
  });

  it('writes no activity when nothing changes', async () => {
    const i = mk();
    await t.call('PATCH', `/issues/${i.id}`, { title: 'Issue' });
    expect(await activityOf(i.id)).toHaveLength(1);
  });

  it('sets and clears completedAt across done transitions', async () => {
    const i = mk();
    const done = await t.call<Issue>('PATCH', `/issues/${i.id}`, { statusId: sts[DONE]!.id });
    expect(done.body.completedAt).not.toBeNull();
    const back = await t.call<Issue>('PATCH', `/issues/${i.id}`, { statusId: sts[TODO]!.id });
    expect(back.body.completedAt).toBeNull();
  });

  it('replaces labels and logs it', async () => {
    const a = (await t.call<{ id: number }>('POST', '/labels', { name: 'a' })).body;
    const b = (await t.call<{ id: number }>('POST', '/labels', { name: 'b' })).body;
    const i = mk({ labelIds: [a.id] });
    expect(i.labelIds).toEqual([a.id]);
    const res = await t.call<Issue>('PATCH', `/issues/${i.id}`, { labelIds: [b.id, a.id] });
    expect(res.body.labelIds).toEqual([a.id, b.id]);
    expect((await activityOf(i.id)).some((x) => x.field === 'labels' && x.toValue === 'a, b')).toBe(
      true,
    );
    expect((await t.call('PATCH', `/issues/${i.id}`, { labelIds: [999] })).status).toBe(400);
  });
});

describe('sprints on issues', () => {
  it('subtasks follow their parent between sprints and cannot be moved directly', async () => {
    const s = sprint();
    const task = mk();
    const sub = mk({ type: 'subtask', parentId: task.id });
    await t.call('PATCH', `/issues/${task.id}`, { sprintId: s.id });
    expect(issues.get(t.db, sub.id).sprintId).toBe(s.id);
    const res = await t.call('PATCH', `/issues/${sub.id}`, { sprintId: null });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code: 'subtask_sprint_locked' } });
  });

  it('new subtasks inherit the parent sprint', () => {
    const s = sprint();
    const task = mk({ sprintId: s.id });
    expect(mk({ type: 'subtask', parentId: task.id }).sprintId).toBe(s.id);
  });

  it('rejects adding to a closed sprint', async () => {
    const s = sprint('closed');
    const i = mk();
    expect((await t.call('PATCH', `/issues/${i.id}`, { sprintId: s.id })).status).toBe(409);
  });
});

describe('move', () => {
  it('reorders with a single-row rank change', async () => {
    const [a, b, c] = [mk({ title: 'a' }), mk({ title: 'b' }), mk({ title: 'c' })];
    // Move c between a and b.
    await t.call('POST', `/issues/${c.id}/move`, { prevId: a.id, nextId: b.id });
    const list = (
      await t.call<Issue[]>(
        'GET',
        `/issues?criteria=${encodeURIComponent(JSON.stringify({ projectIds: [p.id] }))}`,
      )
    ).body;
    expect(list.map((i) => i.title)).toEqual(['a', 'c', 'b']);
    // Move a to the end.
    await t.call('POST', `/issues/${a.id}/move`, { prevId: b.id, nextId: null });
    const list2 = (await t.call<Issue[]>('GET', '/issues')).body;
    expect(list2.map((i) => i.title)).toEqual(['c', 'b', 'a']);
  });

  it('changes status and sprint atomically and logs as moved', async () => {
    const s = sprint();
    const i = mk();
    const res = await t.call<Issue>('POST', `/issues/${i.id}/move`, {
      statusId: sts[DONE]!.id,
      sprintId: s.id,
    });
    expect(res.body).toMatchObject({ statusId: sts[DONE]!.id, sprintId: s.id });
    expect(res.body.completedAt).not.toBeNull();
    const moved = (await activityOf(i.id)).filter((a) => a.kind === 'moved');
    expect(moved.map((a) => a.field ?? '').sort((x, y) => x.localeCompare(y))).toEqual([
      'sprint',
      'status',
    ]);
  });

  it('rolls back entirely on a rule violation', async () => {
    const closed = sprint('closed');
    const i = mk();
    const res = await t.call('POST', `/issues/${i.id}/move`, {
      statusId: sts[DONE]!.id,
      sprintId: closed.id,
    });
    expect(res.status).toBe(409);
    expect(issues.get(t.db, i.id).statusId).toBe(sts[TODO]!.id);
  });
});
