import type { Activity, Comment, Issue, Label, Sprint, Status, Today } from '@planner/shared';

/** Lookups needed to render ids as names. */
export interface Ctx {
  status: Map<number, Status>;
  label: Map<number, Label>;
  sprint: Map<number, Sprint>;
  issueKey: Map<number, string>;
}

export function makeCtx(
  statuses: Status[],
  labels: Label[],
  sprints: Sprint[],
  issues: Issue[] = [],
): Ctx {
  return {
    status: new Map(statuses.map((s) => [s.id, s])),
    label: new Map(labels.map((l) => [l.id, l])),
    sprint: new Map(sprints.map((s) => [s.id, s])),
    issueKey: new Map(issues.map((i) => [i.id, i.key])),
  };
}

/** One line: `HOME-12 [task] Title — In Progress · high · due 2026-12-01 · #label`. */
export function issueLine(i: Issue, ctx: Ctx): string {
  const parts = [ctx.status.get(i.statusId)?.name ?? `status#${i.statusId}`, i.priority];
  if (i.dueDate) parts.push(`due ${i.dueDate}`);
  if (i.plannedDate) parts.push(`planned ${i.plannedDate}`);
  if (i.estimate !== null) parts.push(`${i.estimate} pts`);
  if (i.sprintId !== null) parts.push(`sprint: ${ctx.sprint.get(i.sprintId)?.name ?? i.sprintId}`);
  const parent = i.parentId !== null ? ctx.issueKey.get(i.parentId) : undefined;
  if (parent) parts.push(`parent ${parent}`);
  const labels = i.labelIds.map((id) => `#${ctx.label.get(id)?.name ?? id}`);
  return `${i.key} [${i.type}] ${i.title} — ${[...parts, ...labels].join(' · ')}`;
}

export function issueList(issues: Issue[], ctx: Ctx, empty = '(none)'): string {
  return issues.length ? issues.map((i) => `- ${issueLine(i, ctx)}`).join('\n') : empty;
}

export function todayText(t: Today, ctx: Ctx): string {
  const out = [`Today: ${t.date}`];
  const section = (title: string, xs: Issue[]) => {
    if (xs.length) out.push('', `## ${title} (${xs.length})`, issueList(xs, ctx));
  };
  section('Overdue', t.overdue);
  section('Carried over (planned earlier, not done)', t.carriedOver);
  section('Planned for today', t.today);
  section('In progress (active sprint)', t.inProgress);
  const upcomingCount = t.upcoming.reduce((n, d) => n + d.issues.length, 0);
  if (upcomingCount) {
    out.push('', `## Upcoming, next 7 days (${upcomingCount})`);
    for (const d of t.upcoming) out.push(`### ${d.date}`, issueList(d.issues, ctx));
  }
  if (out.length === 1) out.push('', 'Nothing overdue, planned, in progress, or upcoming.');
  return out.join('\n');
}

const activityText = (a: Activity): string => {
  switch (a.kind) {
    case 'created':
      return 'created';
    case 'commented':
      return `commented: ${a.toValue ?? ''}`;
    case 'comment_edited':
      return 'edited a comment';
    case 'comment_deleted':
      return 'deleted a comment';
    default:
      return a.field === 'description'
        ? 'updated description'
        : `${a.kind === 'moved' ? 'moved' : 'changed'} ${a.field}: ${a.fromValue ?? '—'} → ${a.toValue ?? '—'}`;
  }
};

export function issueDetail(
  i: Issue,
  ctx: Ctx,
  children: Issue[],
  comments: Comment[],
  activity: Activity[],
): string {
  const out = [`# ${issueLine(i, ctx)}`, ''];
  out.push(i.description.trim() ? i.description : '_No description._');
  if (i.type !== 'subtask') {
    out.push(
      '',
      `## ${i.type === 'epic' ? 'Issues in this epic' : 'Subtasks'} (${children.length})`,
    );
    out.push(issueList(children, ctx));
  }
  out.push('', `## Comments (${comments.length})`);
  out.push(
    comments.length
      ? comments
          .map((c) => `- ${c.createdAt.slice(0, 16).replace('T', ' ')}Z [${c.author}]: ${c.body}`)
          .join('\n')
      : '(none)',
  );
  const recent = activity.slice(-15);
  out.push('', `## Recent activity (${recent.length} of ${activity.length})`);
  out.push(
    recent
      .map(
        (a) => `- ${a.createdAt.slice(0, 16).replace('T', ' ')}Z [${a.actor}] ${activityText(a)}`,
      )
      .join('\n'),
  );
  return out.join('\n');
}
