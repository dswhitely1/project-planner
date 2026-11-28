import { and, asc, eq, sql } from 'drizzle-orm';
import {
  STATUS_CATEGORIES,
  type CreateStatusInput,
  type Status,
  type StatusCategory,
  type UpdateStatusInput,
} from '@planner/shared';
import type { Db, DbOrTx } from '../../db/client';
import { issues, statuses } from '../../db/schema';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { nowIso } from '../../lib/time';
import { recordChanges } from '../activity/service';

export const DEFAULT_STATUSES: { name: string; category: StatusCategory }[] = [
  { name: 'To Do', category: 'todo' },
  { name: 'In Progress', category: 'in_progress' },
  { name: 'Done', category: 'done' },
];

export function list(db: DbOrTx, projectId: number): Status[] {
  return db
    .select()
    .from(statuses)
    .where(eq(statuses.projectId, projectId))
    .orderBy(asc(statuses.position), asc(statuses.id))
    .all();
}

export function listAll(db: DbOrTx): Status[] {
  return db
    .select()
    .from(statuses)
    .orderBy(asc(statuses.projectId), asc(statuses.position), asc(statuses.id))
    .all();
}

export function get(db: DbOrTx, id: number): Status {
  const row = db.select().from(statuses).where(eq(statuses.id, id)).get();
  if (!row) throw notFound('Status');
  return row;
}

export function createDefaults(db: DbOrTx, projectId: number): Status[] {
  return DEFAULT_STATUSES.map((s, i) =>
    db
      .insert(statuses)
      .values({ projectId, ...s, position: i })
      .returning()
      .get(),
  );
}

export function create(db: DbOrTx, projectId: number, input: CreateStatusInput): Status {
  const max = db
    .select({ m: sql<number | null>`max(${statuses.position})` })
    .from(statuses)
    .where(eq(statuses.projectId, projectId))
    .get();
  return db
    .insert(statuses)
    .values({ projectId, ...input, position: (max?.m ?? -1) + 1 })
    .returning()
    .get();
}

/** Ensures every category still has a status if `excludeId` were removed / recategorised. */
function assertCategoriesCovered(
  db: DbOrTx,
  projectId: number,
  excludeId: number,
  replacementCategory?: StatusCategory,
) {
  const remaining = list(db, projectId).filter((s) => s.id !== excludeId);
  const cats = new Set(remaining.map((s) => s.category));
  if (replacementCategory) cats.add(replacementCategory);
  const missing = STATUS_CATEGORIES.filter((c) => !cats.has(c));
  if (missing.length > 0) {
    throw conflict(
      'last_status_in_category',
      `A project needs at least one status in each category (missing: ${missing.join(', ')})`,
      { missing },
    );
  }
}

export function update(db: Db, id: number, input: UpdateStatusInput): Status {
  return db.transaction((tx) => {
    const before = get(tx, id);
    if (input.category && input.category !== before.category) {
      assertCategoriesCovered(tx, before.projectId, id, input.category);
      // Keep completedAt consistent with the new category.
      const completedAt = input.category === 'done' ? nowIso() : null;
      if ((before.category === 'done') !== (input.category === 'done')) {
        tx.update(issues).set({ completedAt }).where(eq(issues.statusId, id)).run();
      }
    }
    if (Object.keys(input).length === 0) return before;
    return tx.update(statuses).set(input).where(eq(statuses.id, id)).returning().get();
  });
}

export function remove(db: Db, id: number, reassignTo?: number): void {
  db.transaction((tx) => {
    const status = get(tx, id);
    const using = tx
      .select({ id: issues.id, completedAt: issues.completedAt })
      .from(issues)
      .where(eq(issues.statusId, id))
      .all();
    assertCategoriesCovered(tx, status.projectId, id);
    if (using.length > 0) {
      if (reassignTo === undefined) {
        throw conflict('status_in_use', `${using.length} issue(s) use this status`, {
          count: using.length,
        });
      }
      if (reassignTo === id) throw badRequest('invalid_reassign', 'Cannot reassign to itself');
      const target = get(tx, reassignTo);
      if (target.projectId !== status.projectId) {
        throw badRequest('invalid_reassign', 'Target status belongs to another project');
      }
      const now = nowIso();
      for (const issue of using) {
        const completedAt = target.category === 'done' ? (issue.completedAt ?? now) : null;
        tx.update(issues)
          .set({ statusId: target.id, completedAt, updatedAt: now })
          .where(eq(issues.id, issue.id))
          .run();
        recordChanges(tx, issue.id, [{ field: 'status', from: status.name, to: target.name }]);
      }
    }
    tx.delete(statuses).where(eq(statuses.id, id)).run();
  });
}

export function reorder(db: Db, projectId: number, ids: number[]): Status[] {
  return db.transaction((tx) => {
    const current = list(tx, projectId);
    const currentIds = new Set(current.map((s) => s.id));
    if (ids.length !== current.length || !ids.every((i) => currentIds.has(i))) {
      throw badRequest('invalid_order', 'ids must list every status of the project exactly once');
    }
    ids.forEach((sid, position) => {
      tx.update(statuses)
        .set({ position })
        .where(and(eq(statuses.id, sid), eq(statuses.projectId, projectId)))
        .run();
    });
    return list(tx, projectId);
  });
}

/** First status of the project in the given category (by position). */
export function firstInCategory(db: DbOrTx, projectId: number, category: StatusCategory): Status {
  const row = db
    .select()
    .from(statuses)
    .where(and(eq(statuses.projectId, projectId), eq(statuses.category, category)))
    .orderBy(asc(statuses.position), asc(statuses.id))
    .get();
  if (!row) throw conflict('no_status_in_category', `Project has no ${category} status`);
  return row;
}
