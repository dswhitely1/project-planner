import { and, eq, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { PRIORITIES, type Issue, type Today } from '@planner/shared';
import type { DbOrTx } from '../../db/client';
import { issues, projects, sprints, statuses } from '../../db/schema';
import { hydrate } from '../issues/service';

const priorityOrder = new Map(PRIORITIES.map((p, i) => [p, i]));
const byPriorityThenRank = (a: Issue, b: Issue) =>
  priorityOrder.get(a.priority)! - priorityOrder.get(b.priority)! ||
  (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.id - b.id);

/**
 * Today view for local date D. Each issue appears in exactly one group,
 * with precedence overdue > carriedOver > today > inProgress (ADR-005).
 */
export function getToday(db: DbOrTx, date: string): Today {
  const base = and(
    isNull(projects.archivedAt),
    ne(statuses.category, 'done'),
    or(
      lt(issues.dueDate, date),
      eq(issues.dueDate, date),
      eq(issues.plannedDate, date),
      lt(issues.plannedDate, date),
      and(
        eq(statuses.category, 'in_progress'),
        inArray(
          issues.sprintId,
          sql`(select ${sprints.id} from ${sprints} where ${sprints.state} = 'active')`,
        ),
      ),
    ),
  );
  const rows = db
    .select({ issue: issues, category: statuses.category })
    .from(issues)
    .innerJoin(projects, eq(projects.id, issues.projectId))
    .innerJoin(statuses, eq(statuses.id, issues.statusId))
    .where(base)
    .all();
  const all = hydrate(
    db,
    rows.map((r) => r.issue),
  );
  const out: Today = { date, overdue: [], carriedOver: [], today: [], inProgress: [] };
  for (const i of all) {
    if (i.dueDate !== null && i.dueDate < date) out.overdue.push(i);
    else if (i.plannedDate !== null && i.plannedDate < date) out.carriedOver.push(i);
    else if (i.plannedDate === date || i.dueDate === date) out.today.push(i);
    else out.inProgress.push(i);
  }
  out.overdue.sort((a, b) =>
    a.dueDate! < b.dueDate! ? -1 : a.dueDate! > b.dueDate! ? 1 : byPriorityThenRank(a, b),
  );
  out.carriedOver.sort((a, b) =>
    a.plannedDate! < b.plannedDate!
      ? -1
      : a.plannedDate! > b.plannedDate!
        ? 1
        : byPriorityThenRank(a, b),
  );
  out.today.sort(byPriorityThenRank);
  out.inProgress.sort(byPriorityThenRank);
  return out;
}
