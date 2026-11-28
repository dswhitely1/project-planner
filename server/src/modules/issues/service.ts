import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { generateKeyBetween } from 'fractional-indexing';
import type {
  CreateIssueInput,
  Issue,
  IssueType,
  MoveIssueInput,
  UpdateIssueInput,
} from '@planner/shared';
import { CreateIssueSchema } from '@planner/shared';
import type { Db, DbOrTx } from '../../db/client';
import { issueLabels, issues, labels, sprints, statuses } from '../../db/schema';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { nowIso } from '../../lib/time';
import { record, recordChanges, type Change } from '../activity/service';
import * as labelService from '../labels/service';
import * as projectService from '../projects/service';
import * as statusService from '../statuses/service';
import { describeParentRule, parentAllowed } from './rules';

export type IssueRow = typeof issues.$inferSelect;

// ---------- reads ----------

export function labelIdsFor(db: DbOrTx, issueIds: number[]): Map<number, number[]> {
  const map = new Map<number, number[]>();
  if (issueIds.length === 0) return map;
  const rows = db
    .select({ issueId: issueLabels.issueId, labelId: issueLabels.labelId })
    .from(issueLabels)
    .innerJoin(labels, eq(labels.id, issueLabels.labelId))
    .where(inArray(issueLabels.issueId, issueIds))
    .orderBy(asc(labels.name))
    .all();
  for (const r of rows) {
    const list = map.get(r.issueId) ?? [];
    list.push(r.labelId);
    map.set(r.issueId, list);
  }
  return map;
}

export function hydrate(db: DbOrTx, rows: IssueRow[]): Issue[] {
  const lbl = labelIdsFor(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...r, labelIds: lbl.get(r.id) ?? [] }));
}

export function getRow(db: DbOrTx, id: number): IssueRow {
  const row = db.select().from(issues).where(eq(issues.id, id)).get();
  if (!row) throw notFound('Issue');
  return row;
}

export const get = (db: DbOrTx, id: number): Issue => hydrate(db, [getRow(db, id)])[0]!;

export function getByIdOrKey(db: DbOrTx, idOrKey: string): Issue {
  if (/^\d+$/.test(idOrKey)) return get(db, Number(idOrKey));
  const row = db.select().from(issues).where(eq(issues.key, idOrKey.toUpperCase())).get();
  if (!row) throw notFound('Issue');
  return hydrate(db, [row])[0]!;
}

function childrenOf(db: DbOrTx, id: number): IssueRow[] {
  return db.select().from(issues).where(eq(issues.parentId, id)).all();
}

// ---------- helpers ----------

function maxRank(db: DbOrTx): string | null {
  const r = db
    .select({ m: sql<string | null>`max(${issues.rank})` })
    .from(issues)
    .get();
  return r?.m ?? null;
}

function statusInProject(db: DbOrTx, statusId: number, projectId: number) {
  const s = db.select().from(statuses).where(eq(statuses.id, statusId)).get();
  if (!s || s.projectId !== projectId) {
    throw badRequest('invalid_status', 'Status does not belong to the issue’s project');
  }
  return s;
}

function sprintRow(db: DbOrTx, sprintId: number | null) {
  if (sprintId === null) return null;
  const s = db.select().from(sprints).where(eq(sprints.id, sprintId)).get();
  if (!s) throw badRequest('invalid_sprint', 'Sprint does not exist');
  return s;
}

function assertSprintOpen(db: DbOrTx, sprintId: number | null) {
  const s = sprintRow(db, sprintId);
  if (s?.state === 'closed')
    throw conflict('sprint_closed', 'Cannot add issues to a closed sprint');
  return s;
}

function resolveParent(
  db: DbOrTx,
  type: IssueType,
  parentId: number | null,
  projectId: number,
  selfId?: number,
): IssueRow | null {
  const parent = parentId === null ? null : getRowOr400(db, parentId);
  if (parent) {
    if (parent.id === selfId)
      throw conflict('invalid_hierarchy', 'An issue cannot be its own parent');
    if (parent.projectId !== projectId) {
      throw conflict('invalid_hierarchy', 'Parent must be in the same project');
    }
  }
  if (!parentAllowed(type, parent?.type ?? null)) {
    throw conflict('invalid_hierarchy', describeParentRule(type));
  }
  return parent;
}

function getRowOr400(db: DbOrTx, id: number): IssueRow {
  const row = db.select().from(issues).where(eq(issues.id, id)).get();
  if (!row) throw badRequest('invalid_parent', 'Parent issue does not exist');
  return row;
}

function setLabels(tx: DbOrTx, issueId: number, labelIds: number[]) {
  labelService.requireAll(tx, labelIds);
  tx.delete(issueLabels).where(eq(issueLabels.issueId, issueId)).run();
  for (const labelId of new Set(labelIds)) {
    tx.insert(issueLabels).values({ issueId, labelId }).run();
  }
}

// Display values for the activity log (ADR-004: store resolved names).
const disp = {
  status: (db: DbOrTx, id: number) =>
    db.select({ n: statuses.name }).from(statuses).where(eq(statuses.id, id)).get()?.n ?? `#${id}`,
  sprint: (db: DbOrTx, id: number | null) =>
    id === null
      ? 'Backlog'
      : (db.select({ n: sprints.name }).from(sprints).where(eq(sprints.id, id)).get()?.n ??
        `#${id}`),
  parent: (db: DbOrTx, id: number | null) =>
    id === null
      ? null
      : (db.select({ k: issues.key }).from(issues).where(eq(issues.id, id)).get()?.k ?? `#${id}`),
  labels: (db: DbOrTx, ids: number[]) =>
    ids.length === 0
      ? null
      : db
          .select({ n: labels.name })
          .from(labels)
          .where(inArray(labels.id, ids))
          .orderBy(asc(labels.name))
          .all()
          .map((l) => l.n)
          .join(', '),
};
const str = (v: string | number | null | undefined) =>
  v === null || v === undefined ? null : String(v);

// ---------- writes ----------

export function create(db: Db, rawInput: CreateIssueInput): Issue {
  const input = CreateIssueSchema.parse(rawInput);
  return db.transaction((tx) => {
    const project = projectService.getRow(tx, input.projectId);
    if (project.archivedAt) throw conflict('project_archived', 'Project is archived');

    const status =
      input.statusId !== undefined
        ? statusInProject(tx, input.statusId, project.id)
        : statusService.list(tx, project.id)[0];
    if (!status) throw conflict('no_status', 'Project has no statuses');

    const parent = resolveParent(tx, input.type, input.parentId ?? null, project.id);

    let sprintId = input.sprintId ?? null;
    if (input.type === 'subtask') {
      const inherited = parent!.sprintId;
      if (input.sprintId !== undefined && input.sprintId !== inherited) {
        throw conflict('subtask_sprint_locked', 'A subtask always shares its parent’s sprint');
      }
      sprintId = inherited;
    }
    if (sprintRow(tx, sprintId)?.state === 'closed') {
      throw conflict(
        'sprint_closed',
        input.type === 'subtask'
          ? 'The parent issue is in a closed sprint; move it to an open sprint or the backlog first'
          : 'Cannot add issues to a closed sprint',
      );
    }

    const { seq, key } = projectService.reserveSeq(tx, project.id);
    const now = nowIso();
    const row = tx
      .insert(issues)
      .values({
        projectId: project.id,
        seq,
        key,
        type: input.type,
        title: input.title,
        description: input.description,
        statusId: status.id,
        priority: input.priority,
        parentId: parent?.id ?? null,
        sprintId,
        dueDate: input.dueDate ?? null,
        plannedDate: input.plannedDate ?? null,
        estimate: input.estimate ?? null,
        rank: generateKeyBetween(maxRank(tx), null),
        completedAt: status.category === 'done' ? now : null,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();
    if (input.labelIds?.length) setLabels(tx, row.id, input.labelIds);
    record(tx, row.id, 'created');
    return get(tx, row.id);
  });
}

interface ApplyOptions {
  kind?: 'field_changed' | 'moved';
  rank?: string;
}

/** Shared by update() and move(): validates, writes, cascades, logs. */
export function applyPatch(
  tx: DbOrTx,
  id: number,
  patch: UpdateIssueInput,
  opts: ApplyOptions = {},
): void {
  const before = getRow(tx, id);
  const beforeLabels = labelIdsFor(tx, [id]).get(id) ?? [];

  const type = patch.type ?? before.type;
  const parentId = patch.parentId !== undefined ? patch.parentId : before.parentId;
  const typeOrParentChanged = type !== before.type || parentId !== before.parentId;

  let parent: IssueRow | null = null;
  if (typeOrParentChanged) {
    parent = resolveParent(tx, type, parentId, before.projectId, id);
    if (type !== before.type) {
      for (const child of childrenOf(tx, id)) {
        if (!parentAllowed(child.type, type)) {
          throw conflict(
            'invalid_hierarchy',
            `Changing type to ${type} would leave child ${child.key} (${child.type}) invalid`,
          );
        }
      }
    }
  } else if (parentId !== null) {
    parent = getRow(tx, parentId);
  }

  // Sprint (rule 3): subtasks follow their parent.
  let sprintId = before.sprintId;
  if (type === 'subtask') {
    if (patch.sprintId !== undefined && patch.sprintId !== parent!.sprintId) {
      throw conflict('subtask_sprint_locked', 'A subtask always shares its parent’s sprint');
    }
    sprintId = parent!.sprintId;
  } else if (patch.sprintId !== undefined) {
    sprintId = patch.sprintId;
  }

  // Status + completion (rule 4).
  let statusId = before.statusId;
  let completedAt = before.completedAt;
  if (patch.statusId !== undefined && patch.statusId !== before.statusId) {
    const next = statusInProject(tx, patch.statusId, before.projectId);
    const prev = statusService.get(tx, before.statusId);
    statusId = next.id;
    if (next.category === 'done' && prev.category !== 'done') completedAt = nowIso();
    if (next.category !== 'done') completedAt = null;
  }

  // Closed sprints are read-only (rule 6): nothing joins them, and done work
  // never leaves them. Unfinished issues may leave so they can be rescheduled.
  if (sprintId !== before.sprintId) {
    assertSprintOpen(tx, sprintId);
    if (sprintRow(tx, before.sprintId)?.state === 'closed') {
      const doneAfter = statusService.get(tx, statusId).category === 'done';
      if (doneAfter) {
        throw conflict('sprint_closed', 'Done issues stay in their closed sprint’s record');
      }
    }
  }

  const now = nowIso();
  tx.update(issues)
    .set({
      type,
      parentId,
      sprintId,
      statusId,
      completedAt,
      title: patch.title ?? before.title,
      description: patch.description ?? before.description,
      priority: patch.priority ?? before.priority,
      dueDate: patch.dueDate !== undefined ? patch.dueDate : before.dueDate,
      plannedDate: patch.plannedDate !== undefined ? patch.plannedDate : before.plannedDate,
      estimate: patch.estimate !== undefined ? patch.estimate : before.estimate,
      rank: opts.rank ?? before.rank,
      updatedAt: now,
    })
    .where(eq(issues.id, id))
    .run();

  // Cascade sprint to subtasks.
  if (sprintId !== before.sprintId) {
    tx.update(issues)
      .set({ sprintId, updatedAt: now })
      .where(and(eq(issues.parentId, id), eq(issues.type, 'subtask')))
      .run();
  }

  if (patch.labelIds) setLabels(tx, id, patch.labelIds);

  const after = getRow(tx, id);
  const changes: Change[] = [];
  const simple = ['title', 'type', 'priority', 'dueDate', 'plannedDate', 'estimate'] as const;
  for (const f of simple) changes.push({ field: f, from: str(before[f]), to: str(after[f]) });
  if (before.description !== after.description) {
    changes.push({ field: 'description', from: null, to: 'updated' });
  }
  if (before.statusId !== after.statusId) {
    changes.push({
      field: 'status',
      from: disp.status(tx, before.statusId),
      to: disp.status(tx, after.statusId),
    });
  }
  if (before.sprintId !== after.sprintId) {
    changes.push({
      field: 'sprint',
      from: disp.sprint(tx, before.sprintId),
      to: disp.sprint(tx, after.sprintId),
    });
  }
  if (before.parentId !== after.parentId) {
    changes.push({
      field: 'parent',
      from: disp.parent(tx, before.parentId),
      to: disp.parent(tx, after.parentId),
    });
  }
  if (patch.labelIds) {
    const byId = (x: number, y: number) => x - y;
    const a = [...beforeLabels].sort(byId).join(',');
    const b = [...new Set(patch.labelIds)].sort(byId).join(',');
    if (a !== b)
      changes.push({
        field: 'labels',
        from: disp.labels(tx, beforeLabels),
        to: disp.labels(tx, patch.labelIds),
      });
  }
  const moveFields = new Set(['status', 'sprint']);
  for (const ch of changes) {
    const kind = opts.kind === 'moved' && moveFields.has(ch.field) ? 'moved' : 'field_changed';
    recordChanges(tx, id, [ch], kind);
  }
}

export function update(db: Db, id: number, patch: UpdateIssueInput): Issue {
  return db.transaction((tx) => {
    applyPatch(tx, id, patch);
    return get(tx, id);
  });
}

/** Board/backlog drag: status + sprint + rank in one transaction (ADR-003). */
export function move(db: Db, id: number, input: MoveIssueInput): Issue {
  return db.transaction((tx) => {
    const prev = input.prevId ? getRowOr400(tx, input.prevId) : null;
    const next = input.nextId ? getRowOr400(tx, input.nextId) : null;
    let rank: string | undefined;
    if (input.prevId !== undefined || input.nextId !== undefined) {
      const lo = prev?.rank ?? null;
      const hi = next?.rank ?? null;
      rank =
        lo !== null && hi !== null && lo >= hi
          ? generateKeyBetween(lo, null)
          : generateKeyBetween(lo, hi);
    }
    const patch: UpdateIssueInput = {};
    if (input.statusId !== undefined) patch.statusId = input.statusId;
    if (input.sprintId !== undefined) patch.sprintId = input.sprintId;
    applyPatch(tx, id, patch, { kind: 'moved', ...(rank ? { rank } : {}) });
    return get(tx, id);
  });
}

export function remove(db: Db, id: number): void {
  db.transaction((tx) => {
    getRow(tx, id);
    // Subtasks are deleted with their parent; epic children are detached by FK (SET NULL).
    tx.delete(issues)
      .where(and(eq(issues.parentId, id), eq(issues.type, 'subtask')))
      .run();
    tx.delete(issues).where(eq(issues.id, id)).run();
  });
}
