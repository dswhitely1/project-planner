import { asc, eq, sql } from 'drizzle-orm';
import {
  IssueCriteriaSchema,
  type CreateSavedFilterInput,
  type SavedFilter,
  type UpdateSavedFilterInput,
} from '@planner/shared';
import type { Db, DbOrTx } from '../../db/client';
import { savedFilters } from '../../db/schema';
import { badRequest, notFound } from '../../lib/errors';

type Row = typeof savedFilters.$inferSelect;

function toFilter(r: Row): SavedFilter {
  // Stored criteria are re-validated on read; unknown/invalid keys degrade to {}.
  const parsed = IssueCriteriaSchema.safeParse(r.criteria);
  return { ...r, criteria: parsed.success ? parsed.data : {} };
}

export function list(db: DbOrTx): SavedFilter[] {
  return db
    .select()
    .from(savedFilters)
    .orderBy(asc(savedFilters.position), asc(savedFilters.id))
    .all()
    .map(toFilter);
}

function getRow(db: DbOrTx, id: number): Row {
  const r = db.select().from(savedFilters).where(eq(savedFilters.id, id)).get();
  if (!r) throw notFound('Saved filter');
  return r;
}

export function create(db: DbOrTx, input: CreateSavedFilterInput): SavedFilter {
  const max = db
    .select({ m: sql<number | null>`max(${savedFilters.position})` })
    .from(savedFilters)
    .get();
  return toFilter(
    db
      .insert(savedFilters)
      .values({ ...input, position: (max?.m ?? -1) + 1 })
      .returning()
      .get(),
  );
}

export function update(db: DbOrTx, id: number, input: UpdateSavedFilterInput): SavedFilter {
  getRow(db, id);
  if (Object.keys(input).length === 0) return toFilter(getRow(db, id));
  return toFilter(
    db.update(savedFilters).set(input).where(eq(savedFilters.id, id)).returning().get(),
  );
}

export function remove(db: DbOrTx, id: number): void {
  getRow(db, id);
  db.delete(savedFilters).where(eq(savedFilters.id, id)).run();
}

export function reorder(db: Db, ids: number[]): SavedFilter[] {
  return db.transaction((tx) => {
    const current = list(tx);
    const set = new Set(current.map((f) => f.id));
    if (ids.length !== current.length || !ids.every((i) => set.has(i))) {
      throw badRequest('invalid_order', 'ids must list every saved filter exactly once');
    }
    ids.forEach((id, position) =>
      tx.update(savedFilters).set({ position }).where(eq(savedFilters.id, id)).run(),
    );
    return list(tx);
  });
}
