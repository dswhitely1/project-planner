import { and, asc, desc, eq, ne } from 'drizzle-orm';
import type { CreateSprintInput, Sprint, UpdateSprintInput } from '@planner/shared';
import type { Db, DbOrTx } from '../../db/client';
import { issues, sprints, statuses } from '../../db/schema';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { applyPatch } from '../issues/service';

export function list(db: DbOrTx): Sprint[] {
  const all = db.select().from(sprints).orderBy(asc(sprints.startDate), asc(sprints.id)).all();
  const active = all.filter((s) => s.state === 'active');
  const planned = all.filter((s) => s.state === 'planned');
  const closed = db
    .select()
    .from(sprints)
    .where(eq(sprints.state, 'closed'))
    .orderBy(desc(sprints.endDate), desc(sprints.id))
    .all();
  return [...active, ...planned, ...closed];
}

export function get(db: DbOrTx, id: number): Sprint {
  const row = db.select().from(sprints).where(eq(sprints.id, id)).get();
  if (!row) throw notFound('Sprint');
  return row;
}

export function create(db: DbOrTx, input: CreateSprintInput): Sprint {
  return db.insert(sprints).values(input).returning().get();
}

export function update(db: DbOrTx, id: number, input: UpdateSprintInput): Sprint {
  const s = get(db, id);
  if (s.state === 'closed') throw conflict('sprint_closed', 'Closed sprints are read-only');
  const merged = { ...s, ...input };
  if (merged.startDate && merged.endDate && merged.startDate > merged.endDate) {
    throw badRequest('validation_error', 'endDate must be on or after startDate');
  }
  if (Object.keys(input).length === 0) return s;
  return db.update(sprints).set(input).where(eq(sprints.id, id)).returning().get();
}

export function start(db: Db, id: number): Sprint {
  return db.transaction((tx) => {
    const s = get(tx, id);
    if (s.state !== 'planned')
      throw conflict('invalid_sprint_state', 'Only planned sprints can be started');
    const active = tx
      .select({ id: sprints.id })
      .from(sprints)
      .where(and(eq(sprints.state, 'active'), ne(sprints.id, id)))
      .get();
    if (active) throw conflict('sprint_already_active', 'Another sprint is already active');
    return tx.update(sprints).set({ state: 'active' }).where(eq(sprints.id, id)).returning().get();
  });
}

/** Unfinished top-level (non-subtask) issues of a sprint. Subtasks follow their parents. */
function unfinishedParents(tx: DbOrTx, sprintId: number) {
  return tx
    .select({ id: issues.id })
    .from(issues)
    .innerJoin(statuses, eq(statuses.id, issues.statusId))
    .where(
      and(eq(issues.sprintId, sprintId), ne(statuses.category, 'done'), ne(issues.type, 'subtask')),
    )
    .all();
}

export function close(
  db: Db,
  id: number,
  moveTo: number | null,
): { sprint: Sprint; moved: number } {
  return db.transaction((tx) => {
    const s = get(tx, id);
    if (s.state !== 'active')
      throw conflict('invalid_sprint_state', 'Only the active sprint can be closed');
    if (moveTo !== null) {
      if (moveTo === id)
        throw badRequest('invalid_sprint', 'Cannot move issues into the sprint being closed');
      const target = tx.select().from(sprints).where(eq(sprints.id, moveTo)).get();
      if (!target) throw badRequest('invalid_sprint', 'Target sprint does not exist');
      if (target.state !== 'planned') {
        throw conflict(
          'invalid_sprint_state',
          'Unfinished issues can only move to a planned sprint',
        );
      }
    }
    const toMove = unfinishedParents(tx, id);
    for (const { id: issueId } of toMove) applyPatch(tx, issueId, { sprintId: moveTo });
    const sprint = tx
      .update(sprints)
      .set({ state: 'closed' })
      .where(eq(sprints.id, id))
      .returning()
      .get();
    return { sprint, moved: toMove.length };
  });
}

/** Deletes a planned sprint; its issues return to the backlog (with activity). */
export function remove(db: Db, id: number): void {
  db.transaction((tx) => {
    const s = get(tx, id);
    if (s.state !== 'planned')
      throw conflict('invalid_sprint_state', 'Only planned sprints can be deleted');
    const parents = tx
      .select({ id: issues.id })
      .from(issues)
      .where(and(eq(issues.sprintId, id), ne(issues.type, 'subtask')))
      .all();
    for (const { id: issueId } of parents) applyPatch(tx, issueId, { sprintId: null });
    tx.delete(sprints).where(eq(sprints.id, id)).run();
  });
}
