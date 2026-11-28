import { beforeEach, describe, expect, it } from 'vitest';
import type {
  Activity,
  Comment,
  Issue,
  IssueCriteria,
  Project,
  SavedFilter,
  Status,
} from '@planner/shared';
import { sprints } from '../../db/schema';
import { setup, type Ctx } from '../../test/helpers';
import * as issues from '../issues/service';
import { toFtsQuery } from './service';

let t: Ctx;
let p: Project;
let sts: Status[];
beforeEach(async () => {
  t = setup();
  p = (await t.call<Project>('POST', '/projects', { key: 'HOME', name: 'Home' })).body;
  sts = (await t.call<Status[]>('GET', `/projects/${p.id}/statuses`)).body;
});
const mk = (extra: Partial<Parameters<typeof issues.create>[1]> = {}) =>
  issues.create(t.db, { projectId: p.id, title: 'x', ...extra });
const find = async (criteria: IssueCriteria, q?: string) =>
  (
    await t.call<Issue[]>(
      'GET',
      `/search?criteria=${encodeURIComponent(JSON.stringify(criteria))}${q ? `&q=${encodeURIComponent(q)}` : ''}`,
    )
  ).body;

describe('full-text search', () => {
  it('matches title, description, key, and prefix', async () => {
    mk({ title: 'Paint the fence', description: 'Use the green primer' });
    mk({ title: 'Buy groceries' });
    expect((await find({}, 'fence')).map((i) => i.title)).toEqual(['Paint the fence']);
    expect(await find({}, 'prim')).toHaveLength(1);
    expect((await find({}, 'HOME-2')).map((i) => i.title)).toEqual(['Buy groceries']);
  });

  it('indexes comments and keeps the index in sync on edit/delete', async () => {
    const i = mk({ title: 'Plumbing' });
    const c = (
      await t.call<Comment>('POST', `/issues/${i.id}/comments`, { body: 'call the zebra plumber' })
    ).body;
    expect(await find({}, 'zebra')).toHaveLength(1);
    await t.call('PATCH', `/comments/${c.id}`, { body: 'call the giraffe plumber' });
    expect(await find({}, 'zebra')).toHaveLength(0);
    expect(await find({}, 'giraffe')).toHaveLength(1);
    await t.call('DELETE', `/comments/${c.id}`);
    expect(await find({}, 'giraffe')).toHaveLength(0);
  });

  it('updates the index when the title changes and on delete', async () => {
    const i = mk({ title: 'alpha' });
    await t.call('PATCH', `/issues/${i.id}`, { title: 'beta' });
    expect(await find({}, 'alpha')).toHaveLength(0);
    expect(await find({}, 'beta')).toHaveLength(1);
    await t.call('DELETE', `/issues/${i.id}`);
    expect(await find({}, 'beta')).toHaveLength(0);
  });

  it('treats FTS operators and quotes as literal text', async () => {
    mk({ title: 'say "hi" OR NOT' });
    expect(toFtsQuery('a "b')).toBe('"a"* """b"*');
    const res = await t.call('GET', `/search?q=${encodeURIComponent('"hi" OR (NOT* NEAR')}`);
    expect(res.status).toBe(200);
  });
});

describe('criteria', () => {
  it('filters by type, priority, status category, label and dates', async () => {
    const lbl = (await t.call<{ id: number }>('POST', '/labels', { name: 'L' })).body;
    mk({
      title: 'bug-high',
      type: 'bug',
      priority: 'high',
      dueDate: '2026-12-01',
      labelIds: [lbl.id],
    });
    mk({ title: 'done', statusId: sts[2]!.id, plannedDate: '2026-11-28' });
    mk({ title: 'plain' });
    const titles = async (c: IssueCriteria) => (await find(c)).map((i) => i.title);
    expect(await titles({ types: ['bug'] })).toEqual(['bug-high']);
    expect(await titles({ priorities: ['high'] })).toEqual(['bug-high']);
    expect(await titles({ statusCategories: ['done'] })).toEqual(['done']);
    expect(await titles({ labelIds: [lbl.id] })).toEqual(['bug-high']);
    expect(await titles({ dueFrom: '2026-12-01', dueTo: '2026-12-01' })).toEqual(['bug-high']);
    expect(await titles({ plannedTo: '2026-11-30' })).toEqual(['done']);
  });

  it('filters by sprint, epic, and excludes archived unless asked', async () => {
    const s = t.db.insert(sprints).values({ name: 's', state: 'active' }).returning().get();
    const epic = mk({ type: 'epic', title: 'epic' });
    const story = mk({ type: 'story', parentId: epic.id, title: 'story', sprintId: s.id });
    mk({ type: 'subtask', parentId: story.id, title: 'sub' });
    mk({ title: 'loose' });
    const titles = async (c: IssueCriteria) => (await find(c)).map((i) => i.title).sort();
    expect(await titles({ sprint: 'active' })).toEqual(['story', 'sub']);
    expect(await titles({ sprint: s.id })).toEqual(['story', 'sub']);
    expect(await titles({ sprint: 'backlog' })).toEqual(['epic', 'loose']);
    expect(await titles({ epicId: epic.id })).toEqual(['story', 'sub']);
    await t.call('POST', `/projects/${p.id}/archive`);
    expect(await titles({})).toEqual([]);
    expect(await titles({ includeArchived: true })).toHaveLength(4);
  });

  it('rejects unknown criteria keys and bad JSON', async () => {
    expect(
      (await t.call('GET', `/issues?criteria=${encodeURIComponent('{"nope":1}')}`)).status,
    ).toBe(400);
    expect((await t.call('GET', '/issues?criteria=%7Bbad')).status).toBe(400);
  });
});

describe('comments activity', () => {
  it('logs commented/edited/deleted', async () => {
    const i = mk();
    const c = (await t.call<Comment>('POST', `/issues/${i.id}/comments`, { body: 'hello' })).body;
    await t.call('PATCH', `/comments/${c.id}`, { body: 'hello!' });
    await t.call('DELETE', `/comments/${c.id}`);
    const kinds = (await t.call<Activity[]>('GET', `/issues/${i.id}/activity`)).body.map(
      (a) => a.kind,
    );
    expect(kinds).toEqual(['created', 'commented', 'comment_edited', 'comment_deleted']);
    expect((await t.call('POST', `/issues/${i.id}/comments`, { body: '  ' })).status).toBe(400);
    expect((await t.call('POST', '/issues/999/comments', { body: 'x' })).status).toBe(404);
  });
});

describe('saved filters', () => {
  it('creates, lists in order, reorders, updates and deletes', async () => {
    const a = (
      await t.call<SavedFilter>('POST', '/filters', { name: 'Bugs', criteria: { types: ['bug'] } })
    ).body;
    const b = (
      await t.call<SavedFilter>('POST', '/filters', {
        name: 'Urgent',
        criteria: { priorities: ['highest'] },
      })
    ).body;
    expect((await t.call<SavedFilter[]>('GET', '/filters')).body.map((f) => f.name)).toEqual([
      'Bugs',
      'Urgent',
    ]);
    await t.call('POST', '/filters/reorder', { ids: [b.id, a.id] });
    expect((await t.call<SavedFilter[]>('GET', '/filters')).body.map((f) => f.name)).toEqual([
      'Urgent',
      'Bugs',
    ]);
    const upd = await t.call<SavedFilter>('PATCH', `/filters/${a.id}`, { name: 'All bugs' });
    expect(upd.body).toMatchObject({ name: 'All bugs', criteria: { types: ['bug'] } });
    expect(
      (await t.call('POST', '/filters', { name: 'bad', criteria: { types: ['nope'] } })).status,
    ).toBe(400);
    expect((await t.call('DELETE', `/filters/${a.id}`)).status).toBe(204);
  });
});
