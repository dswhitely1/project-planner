import { beforeEach, describe, expect, it } from 'vitest';
import type { Project, Status } from '@planner/shared';
import { setup, type Ctx } from '../../test/helpers';
import * as issues from '../issues/service';

let t: Ctx;
beforeEach(() => {
  t = setup();
});

const createProject = async (key = 'HOME', name = 'Home') =>
  (await t.call<Project>('POST', '/projects', { key, name })).body;

describe('projects', () => {
  it('creates a project with default statuses', async () => {
    const p = await createProject();
    expect(p).toMatchObject({ key: 'HOME', name: 'Home', archivedAt: null });
    expect(p).not.toHaveProperty('nextIssueSeq');
    const { body } = await t.call<Status[]>('GET', `/projects/${p.id}/statuses`);
    expect(body.map((s) => [s.name, s.category])).toEqual([
      ['To Do', 'todo'],
      ['In Progress', 'in_progress'],
      ['Done', 'done'],
    ]);
  });

  it('validates the key format', async () => {
    for (const key of ['h', 'home', 'TOOLONGKEYXX', 'AB1']) {
      const res = await t.call('POST', '/projects', { key, name: 'x' });
      expect(res.status).toBe(400);
    }
  });

  it('rejects duplicate keys with 409', async () => {
    await createProject();
    const res = await t.call('POST', '/projects', { key: 'HOME', name: 'Other' });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code: 'project_key_taken' } });
  });

  it('does not allow changing the key', async () => {
    const p = await createProject();
    const res = await t.call<Project>('PATCH', `/projects/${p.id}`, {
      key: 'NEW',
      name: 'Renamed',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ key: 'HOME', name: 'Renamed' });
  });

  it('archives and hides from the default list', async () => {
    const p = await createProject();
    await createProject('WORK', 'Work');
    await t.call('POST', `/projects/${p.id}/archive`);
    expect((await t.call<Project[]>('GET', '/projects')).body.map((x) => x.key)).toEqual(['WORK']);
    const all = await t.call<Project[]>('GET', '/projects?includeArchived=true');
    expect(all.body).toHaveLength(2);
    await t.call('POST', `/projects/${p.id}/unarchive`);
    expect((await t.call<Project[]>('GET', '/projects')).body).toHaveLength(2);
  });

  it('looks up by key and 404s on unknown', async () => {
    await createProject();
    expect((await t.call('GET', '/projects/by-key/home')).status).toBe(200);
    expect((await t.call('GET', '/projects/999')).status).toBe(404);
  });
});

describe('statuses', () => {
  let p: Project;
  let sts: Status[];
  beforeEach(async () => {
    p = await createProject();
    sts = (await t.call<Status[]>('GET', `/projects/${p.id}/statuses`)).body;
  });

  it('lists all statuses across projects', async () => {
    await createProject('WORK', 'Work');
    expect((await t.call<Status[]>('GET', '/statuses')).body).toHaveLength(6);
  });

  it('adds a status at the end and reorders', async () => {
    const created = await t.call<Status>('POST', `/projects/${p.id}/statuses`, {
      name: 'Review',
      category: 'in_progress',
    });
    expect(created.body.position).toBe(3);
    const ids = [sts[0]!.id, sts[1]!.id, created.body.id, sts[2]!.id];
    const re = await t.call<Status[]>('POST', `/projects/${p.id}/statuses/reorder`, { ids });
    expect(re.body.map((s) => s.name)).toEqual(['To Do', 'In Progress', 'Review', 'Done']);
  });

  it('rejects a reorder that does not list every status', async () => {
    const res = await t.call('POST', `/projects/${p.id}/statuses/reorder`, { ids: [sts[0]!.id] });
    expect(res.status).toBe(400);
  });

  it('refuses to delete the last status in a category', async () => {
    const res = await t.call('DELETE', `/statuses/${sts[2]!.id}`);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code: 'last_status_in_category' } });
  });

  it('refuses to recategorise the last status of a category', async () => {
    const res = await t.call('PATCH', `/statuses/${sts[0]!.id}`, { category: 'done' });
    expect(res.status).toBe(409);
  });

  it('refuses to delete a status in use, then reassigns', async () => {
    const extra = (
      await t.call<Status>('POST', `/projects/${p.id}/statuses`, {
        name: 'Shipped',
        category: 'done',
      })
    ).body;
    const issue = issues.create(t.db, { projectId: p.id, title: 'x', statusId: extra.id });
    expect(issue.completedAt).not.toBeNull();

    const blocked = await t.call('DELETE', `/statuses/${extra.id}`);
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ error: { code: 'status_in_use', details: { count: 1 } } });

    const ok = await t.call('DELETE', `/statuses/${extra.id}?reassignTo=${sts[0]!.id}`);
    expect(ok.status).toBe(204);
    const after = issues.get(t.db, issue.id);
    expect(after.statusId).toBe(sts[0]!.id);
    expect(after.completedAt).toBeNull();
  });

  it('rejects reassigning to a status in another project', async () => {
    const other = await createProject('WORK', 'Work');
    const otherSts = (await t.call<Status[]>('GET', `/projects/${other.id}/statuses`)).body;
    const extra = (
      await t.call<Status>('POST', `/projects/${p.id}/statuses`, { name: 'X', category: 'todo' })
    ).body;
    issues.create(t.db, { projectId: p.id, title: 'x', statusId: extra.id });
    const res = await t.call('DELETE', `/statuses/${extra.id}?reassignTo=${otherSts[0]!.id}`);
    expect(res.status).toBe(400);
  });
});

describe('labels', () => {
  it('creates, enforces case-insensitive unique names, updates and deletes', async () => {
    const a = await t.call<{ id: number }>('POST', '/labels', { name: 'Urgent' });
    expect(a.status).toBe(201);
    expect((await t.call('POST', '/labels', { name: 'urgent' })).status).toBe(409);
    expect((await t.call('PATCH', `/labels/${a.body.id}`, { color: '#ff0000' })).status).toBe(200);
    expect((await t.call('DELETE', `/labels/${a.body.id}`)).status).toBe(204);
    expect((await t.call<unknown[]>('GET', '/labels')).body).toHaveLength(0);
  });
});
