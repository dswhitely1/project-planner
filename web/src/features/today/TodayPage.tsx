import { addDays, type Issue } from '@planner/shared';
import { useEffect, useMemo, useState } from 'react';
import { IssueRow } from '../../components/IssueRow';
import { lastProjectId } from '../../lib/prefs';
import {
  todayLocal,
  useCreateIssue,
  useMarkDone,
  useProjects,
  useToday,
  useUpdateIssue,
} from '../../lib/queries';
import { useSelectableIssues } from '../../lib/selection';

/** Re-renders when the local date changes (e.g. the tab stays open past midnight). */
function useLocalDate() {
  const [date, setDate] = useState(todayLocal);
  useEffect(() => {
    const t = setInterval(() => setDate(todayLocal()), 60_000);
    return () => clearInterval(t);
  }, []);
  return date;
}

export function TodayPage() {
  const date = useLocalDate();
  const { data, isLoading } = useToday(date);
  const projects = useProjects().data ?? [];
  const create = useCreateIssue();
  const update = useUpdateIssue();
  const markDone = useMarkDone();
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState<number | null>(null);

  const effectiveProjectId =
    projectId ?? projects.find((p) => p.id === lastProjectId.get())?.id ?? projects[0]?.id ?? null;

  const all = useMemo(
    () =>
      data
        ? [
            ...data.overdue,
            ...data.carriedOver,
            ...data.today,
            ...data.inProgress,
            ...data.upcoming.flatMap((d) => d.issues),
          ]
        : [],
    [data],
  );
  useSelectableIssues(all);

  const quickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !effectiveProjectId) return;
    create.mutate(
      { projectId: effectiveProjectId, title: title.trim(), plannedDate: date },
      {
        onSuccess: () => {
          lastProjectId.set(effectiveProjectId);
          setTitle('');
        },
      },
    );
  };

  const actions = (i: Issue) => (
    <input
      type="checkbox"
      aria-label={`Mark ${i.key} done`}
      title="Mark done (.)"
      className="h-4 w-4"
      checked={false}
      onChange={() => markDone(i)}
    />
  );
  // Only offered when it would actually move the item off Today: issues due
  // today or earlier stay here by their due date regardless of planned date.
  const tomorrow = (i: Issue) =>
    i.dueDate !== null && i.dueDate <= date ? null : (
      <button
        className="invisible text-xs text-slate-500 group-hover:visible hover:underline"
        onClick={() => update.mutate({ id: i.id, patch: { plannedDate: addDays(date, 1) } })}
      >
        Tomorrow →
      </button>
    );

  const [movingAll, setMovingAll] = useState(false);
  const moveAllToToday = async (items: Issue[]) => {
    setMovingAll(true);
    try {
      for (const i of items) {
        await update.mutateAsync({ id: i.id, patch: { plannedDate: date } });
      }
    } catch {
      // useUpdateIssue already toasts and refetches.
    } finally {
      setMovingAll(false);
    }
  };
  const plannedLabel = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

  const pretty = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="text-2xl font-bold">Today</h1>
      <p className="mb-4 text-sm text-slate-500">{pretty}</p>

      {projects.length > 0 ? (
        <form onSubmit={quickAdd} className="mb-6 flex gap-2">
          <select
            aria-label="Quick-add project"
            className="input"
            value={effectiveProjectId ?? ''}
            onChange={(e) => setProjectId(Number(e.target.value))}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key}
              </option>
            ))}
          </select>
          <input
            aria-label="Quick add"
            className="input flex-1"
            placeholder="Add something to do today… (Enter)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button className="btn-primary" disabled={!title.trim()}>
            Add
          </button>
        </form>
      ) : (
        <p className="mb-6 rounded border border-dashed border-slate-300 p-4 text-sm text-slate-500">
          Create your first project with the <b>+</b> next to Projects in the sidebar.
        </p>
      )}

      {isLoading && <p className="text-sm text-slate-500">Loading…</p>}
      {data && (
        <div className="flex flex-col gap-6">
          <Section
            title="Overdue"
            tone="text-red-600"
            issues={data.overdue}
            actions={actions}
            meta={(i) => <span className="text-xs text-red-600">due {i.dueDate}</span>}
            extra={tomorrow}
          />
          <Section
            title="Carried over"
            tone="text-amber-600"
            issues={data.carriedOver}
            actions={actions}
            meta={(i) => (
              <span className="text-xs text-amber-600" title={`Planned for ${i.plannedDate}`}>
                planned {plannedLabel(i.plannedDate!)}
              </span>
            )}
            extra={(i) => (
              <>
                <button
                  className="invisible text-xs text-indigo-600 group-hover:visible hover:underline"
                  onClick={() => update.mutate({ id: i.id, patch: { plannedDate: date } })}
                >
                  Do today
                </button>
                {tomorrow(i)}
              </>
            )}
            headerAction={
              <button
                className="text-xs font-normal text-indigo-600 normal-case hover:underline disabled:opacity-50"
                disabled={movingAll}
                onClick={() => void moveAllToToday(data.carriedOver)}
              >
                Move all to today
              </button>
            }
          />
          <Section
            title="Planned for today"
            issues={data.today}
            actions={actions}
            extra={tomorrow}
            empty="Nothing planned. Add something above, or plan issues from the backlog."
          />
          <Section
            title="In progress (active sprint)"
            issues={data.inProgress}
            actions={actions}
            extra={tomorrow}
          />
          <UpcomingSection
            days={data.upcoming}
            date={date}
            actions={actions}
            onDoToday={(i) => update.mutate({ id: i.id, patch: { plannedDate: date } })}
          />
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  issues,
  actions,
  meta,
  extra,
  tone,
  empty,
  headerAction,
}: {
  title: string;
  headerAction?: React.ReactNode;
  issues: Issue[];
  actions: (i: Issue) => React.ReactNode;
  meta?: (i: Issue) => React.ReactNode;
  extra: (i: Issue) => React.ReactNode;
  tone?: string;
  empty?: string;
}) {
  if (issues.length === 0 && !empty) return null;
  return (
    <section aria-label={title}>
      <h2 className={`mb-1 text-sm font-semibold uppercase ${tone ?? 'text-slate-500'}`}>
        {title} <span className="font-normal">({issues.length})</span>
        {headerAction && issues.length > 1 && <span className="ml-3">{headerAction}</span>}
      </h2>
      <div className="rounded-md border border-slate-200 dark:border-slate-800">
        {issues.length === 0 && <p className="p-3 text-sm text-slate-400">{empty}</p>}
        {issues.map((i) => (
          <IssueRow
            key={i.id}
            issue={i}
            actions={actions(i)}
            meta={
              <>
                {meta?.(i)}
                {extra(i)}
              </>
            }
          />
        ))}
      </div>
    </section>
  );
}

/** "Tomorrow", or e.g. "Wed, Dec 2". */
function dayLabel(day: string, today: string): string {
  if (day === addDays(today, 1)) return 'Tomorrow';
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/** Next 7 days, grouped by day (ADR-007). */
function UpcomingSection({
  days,
  date,
  actions,
  onDoToday,
}: {
  days: { date: string; issues: Issue[] }[];
  date: string;
  actions: (i: Issue) => React.ReactNode;
  onDoToday: (i: Issue) => void;
}) {
  const total = days.reduce((n, d) => n + d.issues.length, 0);
  const windowEnd = addDays(date, 7);
  return (
    <section aria-label="Upcoming">
      <h2 className="mb-1 text-sm font-semibold text-slate-500 uppercase">
        Upcoming (next 7 days) <span className="font-normal">({total})</span>
      </h2>
      <div className="rounded-md border border-slate-200 dark:border-slate-800">
        {total === 0 && (
          <p className="p-3 text-sm text-slate-400">Nothing due or planned in the next 7 days.</p>
        )}
        {days.map((d) => (
          <div key={d.date} role="group" aria-label={dayLabel(d.date, date)}>
            <h3 className="border-b border-slate-100 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              {dayLabel(d.date, date)}
            </h3>
            {d.issues.map((i) => {
              const dueInWindow = i.dueDate !== null && i.dueDate > date && i.dueDate <= windowEnd;
              return (
                <IssueRow
                  key={i.id}
                  issue={i}
                  actions={actions(i)}
                  meta={
                    <>
                      {dueInWindow ? (
                        <span className="text-xs font-medium text-red-600">
                          {i.dueDate === d.date ? 'due' : `due ${dayLabel(i.dueDate!, date)}`}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">planned</span>
                      )}
                      <button
                        className="invisible text-xs text-indigo-600 group-hover:visible hover:underline"
                        onClick={() => onDoToday(i)}
                      >
                        Do today
                      </button>
                    </>
                  }
                />
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
