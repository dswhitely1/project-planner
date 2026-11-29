import { and, eq, gt, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { PRIORITIES, addDays, type Issue, type Today } from '@planner/shared';
import type { DbOrTx } from '../../db/client';
import { issues, projects, sprints, statuses } from '../../db/schema';
import { hydrate } from '../issues/service';

const priorityOrder = new Map(PRIORITIES.map((p, i) => [p, i]));
const byPriorityThenRank = (a: Issue, b: Issue) =>
  priorityOrder.get(a.priority)! - priorityOrder.get(b.priority)! ||
  (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.id - b.id);

/**
 * Today view for local date D. Each issue appears in exactly one group,
 * with precedence overdue > carriedOver > today > inProgress > upcoming
 * (ADR-005, ADR-007). Upcoming covers (D, D+UPCOMING_DAYS].
 */
export const UPCOMING_DAYS = 7;

/** Earliest of the issue's planned/due dates that falls inside (from, to]. */
function upcomingDay(i: Issue, from: string, to: string): string | null {
  const inWindow = [i.plannedDate, i.dueDate].filter(
    (d): d is string => d !== null && d > from && d <= to,
  );
  return inWindow.length ? inWindow.reduce((a, b) => (a < b ? a : b)) : null;
}

export function getToday(db: DbOrTx, date: string): Today {
  const windowEnd = addDays(date, UPCOMING_DAYS);
  const base = and(
    isNull(projects.archivedAt),
    ne(statuses.category, 'done'),
    or(
      lt(issues.dueDate, date),
      eq(issues.dueDate, date),
      eq(issues.plannedDate, date),
      lt(issues.plannedDate, date),
      and(gt(issues.dueDate, date), lte(issues.dueDate, windowEnd)),
      and(gt(issues.plannedDate, date), lte(issues.plannedDate, windowEnd)),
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
    .select({
      issue: issues,
      category: statuses.category,
      inActiveSprint: sql<number>`coalesce(${issues.sprintId} in (select ${sprints.id} from ${sprints} where ${sprints.state} = 'active'), 0)`,
    })
    .from(issues)
    .innerJoin(projects, eq(projects.id, issues.projectId))
    .innerJoin(statuses, eq(statuses.id, issues.statusId))
    .where(base)
    .all();
  const all = hydrate(
    db,
    rows.map((r) => r.issue),
  );
  const doing = new Set(
    rows.filter((r) => r.category === 'in_progress' && r.inActiveSprint).map((r) => r.issue.id),
  );
  const out: Today = {
    date,
    overdue: [],
    carriedOver: [],
    today: [],
    inProgress: [],
    upcoming: [],
  };
  const byDay = new Map<string, Issue[]>();
  for (const i of all) {
    if (i.dueDate !== null && i.dueDate < date) out.overdue.push(i);
    else if (i.plannedDate !== null && i.plannedDate < date) out.carriedOver.push(i);
    else if (i.plannedDate === date || i.dueDate === date) out.today.push(i);
    else if (doing.has(i.id)) out.inProgress.push(i);
    else {
      const day = upcomingDay(i, date, windowEnd);
      if (day) byDay.set(day, [...(byDay.get(day) ?? []), i]);
    }
  }
  for (const day of [...byDay.keys()].sort()) {
    const dueFirst = (a: Issue, b: Issue) =>
      Number(b.dueDate === day) - Number(a.dueDate === day) || byPriorityThenRank(a, b);
    out.upcoming.push({ date: day, issues: byDay.get(day)!.sort(dueFirst) });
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
