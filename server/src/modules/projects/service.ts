import { asc, eq, isNull } from 'drizzle-orm';
import type { CreateProjectInput, Project, UpdateProjectInput } from '@planner/shared';
import type { Db, DbOrTx } from '../../db/client';
import { projects } from '../../db/schema';
import { conflict, notFound } from '../../lib/errors';
import { nowIso } from '../../lib/time';
import * as statusService from '../statuses/service';

type ProjectRow = typeof projects.$inferSelect;

function toProject({ nextIssueSeq: _seq, ...p }: ProjectRow): Project {
  return p;
}

export function list(db: DbOrTx, opts: { includeArchived?: boolean } = {}): Project[] {
  const q = db.select().from(projects);
  const rows = opts.includeArchived
    ? q.orderBy(asc(projects.name)).all()
    : q.where(isNull(projects.archivedAt)).orderBy(asc(projects.name)).all();
  return rows.map(toProject);
}

export function getRow(db: DbOrTx, id: number): ProjectRow {
  const row = db.select().from(projects).where(eq(projects.id, id)).get();
  if (!row) throw notFound('Project');
  return row;
}

export const get = (db: DbOrTx, id: number) => toProject(getRow(db, id));

export function getByKey(db: DbOrTx, key: string): Project {
  const row = db.select().from(projects).where(eq(projects.key, key.toUpperCase())).get();
  if (!row) throw notFound('Project');
  return toProject(row);
}

export function create(db: Db, input: CreateProjectInput): Project {
  return db.transaction((tx) => {
    const exists = tx
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.key, input.key))
      .get();
    if (exists) throw conflict('project_key_taken', `Project key ${input.key} is already in use`);
    const row = tx
      .insert(projects)
      .values({ key: input.key, name: input.name, ...(input.color ? { color: input.color } : {}) })
      .returning()
      .get();
    statusService.createDefaults(tx, row.id);
    return toProject(row);
  });
}

export function update(db: DbOrTx, id: number, input: UpdateProjectInput): Project {
  getRow(db, id);
  if (Object.keys(input).length === 0) return get(db, id);
  return toProject(
    db
      .update(projects)
      .set({ ...input, updatedAt: nowIso() })
      .where(eq(projects.id, id))
      .returning()
      .get(),
  );
}

export function setArchived(db: DbOrTx, id: number, archived: boolean): Project {
  getRow(db, id);
  const now = nowIso();
  return toProject(
    db
      .update(projects)
      .set({ archivedAt: archived ? now : null, updatedAt: now })
      .where(eq(projects.id, id))
      .returning()
      .get(),
  );
}

/** Atomically reserves the next issue sequence number for a project. */
export function reserveSeq(tx: DbOrTx, projectId: number): { seq: number; key: string } {
  const row = getRow(tx, projectId);
  tx.update(projects)
    .set({ nextIssueSeq: row.nextIssueSeq + 1 })
    .where(eq(projects.id, projectId))
    .run();
  return { seq: row.nextIssueSeq, key: `${row.key}-${row.nextIssueSeq}` };
}
