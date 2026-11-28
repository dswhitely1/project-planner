import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { CreateLabelInput, Label, UpdateLabelInput } from '@planner/shared';
import type { DbOrTx } from '../../db/client';
import { labels } from '../../db/schema';
import { badRequest, conflict, notFound } from '../../lib/errors';

function assertNameFree(db: DbOrTx, name: string, exceptId?: number) {
  const existing = db
    .select({ id: labels.id })
    .from(labels)
    .where(sql`lower(${labels.name}) = lower(${name})`)
    .get();
  if (existing && existing.id !== exceptId) {
    throw conflict('label_name_taken', `A label named "${name}" already exists`);
  }
}

export function list(db: DbOrTx): Label[] {
  return db.select().from(labels).orderBy(asc(labels.name)).all();
}

export function get(db: DbOrTx, id: number): Label {
  const row = db.select().from(labels).where(eq(labels.id, id)).get();
  if (!row) throw notFound('Label');
  return row;
}

export function create(db: DbOrTx, input: CreateLabelInput): Label {
  assertNameFree(db, input.name);
  return db
    .insert(labels)
    .values({ name: input.name, ...(input.color ? { color: input.color } : {}) })
    .returning()
    .get();
}

export function update(db: DbOrTx, id: number, input: UpdateLabelInput): Label {
  get(db, id);
  if (input.name) assertNameFree(db, input.name, id);
  if (Object.keys(input).length === 0) return get(db, id);
  return db.update(labels).set(input).where(eq(labels.id, id)).returning().get();
}

export function remove(db: DbOrTx, id: number): void {
  get(db, id);
  db.delete(labels).where(eq(labels.id, id)).run();
}

/** Throws 400 if any id doesn't exist. Returns labels in the given order. */
export function requireAll(db: DbOrTx, ids: number[]): Label[] {
  if (ids.length === 0) return [];
  const rows = db.select().from(labels).where(inArray(labels.id, ids)).all();
  const unique = new Set(ids);
  if (rows.length !== unique.size)
    throw badRequest('unknown_label', 'One or more labels do not exist');
  return rows;
}
