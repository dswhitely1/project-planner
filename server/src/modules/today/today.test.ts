import { beforeEach, describe, expect, it } from 'vitest';
import type { Project, Status, Today } from '@planner/shared';
import { sprints } from '../../db/schema';
import { setup, type Ctx } from '../../test/helpers';
import * as issues from '../issues/service';

let t: Ctx;
let p: Project;
let sts: Status[];
const D = '2027-01-01';
beforeEach(async () => {
  t = setup();
  p = (await t.call<Project>('POST', '/projects', { key: 'HOME', name: 'Home' })).body;
  sts = (await t.call<Status[]>('GET', `/projects/${p.id}/statuses`)).body;
});
const mk = (title: string, extra: Partial<Parameters<typeof issues.create>[1]> = {}) =>
  issues.create(t.db, { projectId: p.id, title, ...extra });
const today = async (date = D) => (await t.call<Today>('GET', `/today?date=${date}`)).body;
const titles = (xs: { title: string }[]) => xs.map((x) => x.title);

describe('today view', () => {
  it('groups overdue, planned/due today, and in-progress-in-active-sprint', async () => {
    const active = t.db.insert(sprints).values({ name: 'a', state: 'active' }).returning().get();
    const planned = t.db.insert(sprints).values({ name: 'p', state: 'planned' }).returning().get();
    mk('overdue', { dueDate: '2026-12-31' }); // crosses a year boundary
    mk('planned', { plannedDate: D });
    mk('due', { dueDate: D });
    mk('doing', { statusId: sts[1]!.id, sprintId: active.id });
    mk('doing-not-active', { statusId: sts[1]!.id, sprintId: planned.id });
    mk('todo-in-active', { sprintId: active.id });
    mk('future', { plannedDate: '2027-01-02', dueDate: '2027-01-05' });
    mk('done-overdue', { dueDate: '2026-12-01', statusId: sts[2]!.id });

    const r = await today();
    expect(titles(r.overdue)).toEqual(['overdue']);
    expect(titles(r.today).sort()).toEqual(['due', 'planned']);
    expect(titles(r.inProgress)).toEqual(['doing']);
  });

  it('places each issue in exactly one group by precedence', async () => {
    const active = t.db.insert(sprints).values({ name: 'a', state: 'active' }).returning().get();
    mk('overdue-and-planned', {
      dueDate: '2026-12-30',
      plannedDate: D,
      statusId: sts[1]!.id,
      sprintId: active.id,
    });
    mk('planned-and-doing', { plannedDate: D, statusId: sts[1]!.id, sprintId: active.id });
    const r = await today();
    expect(titles(r.overdue)).toEqual(['overdue-and-planned']);
    expect(titles(r.today)).toEqual(['planned-and-doing']);
    expect(r.inProgress).toEqual([]);
  });

  it('sorts by priority then rank; overdue by due date first', async () => {
    mk('low', { plannedDate: D, priority: 'low' });
    mk('highest', { plannedDate: D, priority: 'highest' });
    mk('med-a', { plannedDate: D });
    mk('med-b', { plannedDate: D });
    mk('late2', { dueDate: '2026-12-20' });
    mk('late1', { dueDate: '2026-12-10' });
    const r = await today();
    expect(titles(r.today)).toEqual(['highest', 'med-a', 'med-b', 'low']);
    expect(titles(r.overdue)).toEqual(['late1', 'late2']);
  });

  it('carries over unfinished issues planned for earlier days (ADR-005)', async () => {
    mk('yesterday', { plannedDate: '2026-12-31' }); // across a year boundary
    mk('last-week', { plannedDate: '2026-12-25' });
    mk('done-yesterday', { plannedDate: '2026-12-31', statusId: sts[2]!.id });
    mk('slipped-and-overdue', { plannedDate: '2026-12-20', dueDate: '2026-12-30' });
    mk('slipped-due-today', { plannedDate: '2026-12-30', dueDate: D });
    mk('planned-today', { plannedDate: D });
    const r = await today();
    expect(titles(r.carriedOver)).toEqual(['last-week', 'slipped-due-today', 'yesterday']);
    expect(titles(r.overdue)).toEqual(['slipped-and-overdue']);
    expect(titles(r.today)).toEqual(['planned-today']);
  });

  it('carried-over issues in progress in the active sprint appear once, as carried over', async () => {
    const active = t.db.insert(sprints).values({ name: 'a', state: 'active' }).returning().get();
    mk('slipped-doing', { plannedDate: '2026-12-31', statusId: sts[1]!.id, sprintId: active.id });
    const r = await today();
    expect(titles(r.carriedOver)).toEqual(['slipped-doing']);
    expect(r.inProgress).toEqual([]);
  });

  it('lists upcoming work for the next 7 days, grouped by earliest date (ADR-007)', async () => {
    // D = 2027-01-01; window is 2027-01-02 .. 2027-01-08.
    mk('due-tomorrow', { dueDate: '2027-01-02' });
    mk('planned-tue-due-fri', { plannedDate: '2027-01-03', dueDate: '2027-01-06' });
    mk('due-then-planned', { dueDate: '2027-01-04', plannedDate: '2027-01-07' });
    mk('planned-day7', { plannedDate: '2027-01-08' });
    mk('day8-too-far', { dueDate: '2027-01-09' });
    mk('done-upcoming', { dueDate: '2027-01-02', statusId: sts[2]!.id });
    const r = await today();
    expect(r.upcoming.map((d) => [d.date, titles(d.issues)])).toEqual([
      ['2027-01-02', ['due-tomorrow']],
      ['2027-01-03', ['planned-tue-due-fri']],
      ['2027-01-04', ['due-then-planned']],
      ['2027-01-08', ['planned-day7']],
    ]);
  });

  it('keeps each issue in exactly one group (upcoming is lowest precedence)', async () => {
    const active = t.db.insert(sprints).values({ name: 'a', state: 'active' }).returning().get();
    mk('doing-due-soon', { statusId: sts[1]!.id, sprintId: active.id, dueDate: '2027-01-03' });
    mk('planned-today-due-soon', { plannedDate: D, dueDate: '2027-01-03' });
    mk('slipped-due-soon', { plannedDate: '2026-12-30', dueDate: '2027-01-03' });
    const r = await today();
    expect(titles(r.inProgress)).toEqual(['doing-due-soon']);
    expect(titles(r.today)).toEqual(['planned-today-due-soon']);
    expect(titles(r.carriedOver)).toEqual(['slipped-due-soon']);
    expect(r.upcoming).toEqual([]);
  });

  it('within a day, items due that day come first, then priority', async () => {
    mk('planned-highest', { plannedDate: '2027-01-03', priority: 'highest' });
    mk('due-low', { dueDate: '2027-01-03', priority: 'low' });
    mk('planned-medium', { plannedDate: '2027-01-03' });
    const r = await today();
    expect(titles(r.upcoming[0]!.issues)).toEqual(['due-low', 'planned-highest', 'planned-medium']);
  });

  it('the window crosses month and year boundaries', async () => {
    mk('next-year', { dueDate: '2027-01-02' });
    const r = await today('2026-12-28');
    expect(r.upcoming.map((d) => d.date)).toEqual(['2027-01-02']);
  });

  it('excludes archived projects', async () => {
    mk('planned', { plannedDate: D });
    await t.call('POST', `/projects/${p.id}/archive`);
    expect((await today()).today).toEqual([]);
  });

  it('validates the date', async () => {
    expect((await t.call('GET', '/today')).status).toBe(400);
    expect((await t.call('GET', '/today?date=2027-02-30')).status).toBe(400);
  });
});
