import { and, asc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import type { Issue, IssueCriteria } from '@planner/shared';
import type { DbOrTx } from '../../db/client';
import { issueLabels, issues, projects, sprints, statuses } from '../../db/schema';
import { hydrate } from '../issues/service';

/**
 * Turns free text into a safe FTS5 query: each whitespace-separated term is
 * quoted (so operators/punctuation are literal) and prefix-matched.
 */
export function toFtsQuery(text: string): string | null {
  const terms = text
    // Control characters (incl. NUL) break FTS5 string literals.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/"/g, '""').trim())
    .filter(Boolean);
  if (terms.length === 0) return null;
  return terms.map((t) => `"${t}"*`).join(' ');
}

export function criteriaWhere(c: IssueCriteria): SQL | undefined {
  const conds: (SQL | undefined)[] = [];
  if (!c.includeArchived) {
    conds.push(
      inArray(
        issues.projectId,
        sql`(select ${projects.id} from ${projects} where ${projects.archivedAt} is null)`,
      ),
    );
  }
  if (c.projectIds?.length) conds.push(inArray(issues.projectId, c.projectIds));
  if (c.statusIds?.length) conds.push(inArray(issues.statusId, c.statusIds));
  if (c.statusCategories?.length) {
    conds.push(
      inArray(
        issues.statusId,
        sql`(select ${statuses.id} from ${statuses} where ${inArray(statuses.category, c.statusCategories)})`,
      ),
    );
  }
  if (c.types?.length) conds.push(inArray(issues.type, c.types));
  if (c.priorities?.length) conds.push(inArray(issues.priority, c.priorities));
  if (c.labelIds?.length) {
    conds.push(
      inArray(
        issues.id,
        sql`(select ${issueLabels.issueId} from ${issueLabels} where ${inArray(issueLabels.labelId, c.labelIds)})`,
      ),
    );
  }
  if (c.sprint === 'backlog') conds.push(isNull(issues.sprintId));
  else if (c.sprint === 'active') {
    conds.push(
      inArray(
        issues.sprintId,
        sql`(select ${sprints.id} from ${sprints} where ${sprints.state} = 'active')`,
      ),
    );
  } else if (typeof c.sprint === 'number') conds.push(eq(issues.sprintId, c.sprint));
  if (c.parentId !== undefined) conds.push(eq(issues.parentId, c.parentId));
  if (c.epicId !== undefined) {
    // Direct children of the epic, plus their subtasks.
    conds.push(
      or(
        eq(issues.parentId, c.epicId),
        inArray(
          issues.parentId,
          sql`(select i2.id from ${issues} as i2 where i2.parent_id = ${c.epicId})`,
        ),
      ),
    );
  }
  if (c.dueFrom) conds.push(gte(issues.dueDate, c.dueFrom));
  if (c.dueTo) conds.push(lte(issues.dueDate, c.dueTo));
  if (c.plannedFrom) conds.push(gte(issues.plannedDate, c.plannedFrom));
  if (c.plannedTo) conds.push(lte(issues.plannedDate, c.plannedTo));
  if (c.doneSince) {
    // Done issues only if completed on/after doneSince; non-done issues always.
    conds.push(
      or(
        inArray(
          issues.statusId,
          sql`(select ${statuses.id} from ${statuses} where ${statuses.category} != 'done')`,
        ),
        gte(issues.completedAt, c.doneSince),
      ),
    );
  }
  if (c.text) {
    const q = toFtsQuery(c.text);
    if (q) {
      conds.push(
        inArray(issues.id, sql`(select rowid from issues_fts where issues_fts match ${q})`),
      );
    }
  }
  const defined = conds.filter((x): x is SQL => x !== undefined);
  return defined.length ? and(...defined) : undefined;
}

export function listIssues(db: DbOrTx, criteria: IssueCriteria): Issue[] {
  const rows = db
    .select()
    .from(issues)
    .where(criteriaWhere(criteria))
    .orderBy(asc(issues.rank), asc(issues.id))
    .all();
  return hydrate(db, criteria.limit ? rows.slice(0, criteria.limit) : rows);
}
