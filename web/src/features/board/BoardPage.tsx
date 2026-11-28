import { Link, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { STATUS_CATEGORIES, type Issue, type Status, type StatusCategory } from '@planner/shared';
import { useEffect, useMemo, useState } from 'react';
import { CATEGORY_LABEL } from '../../components/badges';
import { IssueCard } from '../../components/IssueCard';
import { SortableLists, type ListContainer } from '../../components/SortableLists';
import { api } from '../../lib/api';
import { lastProjectId } from '../../lib/prefs';
import { useIssues, useMoveIssue, useSprints, useStatuses } from '../../lib/queries';
import { useSelectableIssues } from '../../lib/selection';
import {
  applyBoardFilters,
  BoardFilters,
  EMPTY_FILTERS,
  epicOf,
  type BoardFilterState,
} from './BoardFilters';

const DONE_WINDOW_DAYS = 14;
/** Start of the day DONE_WINDOW_DAYS ago, as ISO (stable within a day, so it's cache-friendly). */
const doneWindowStart = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - DONE_WINDOW_DAYS);
  return d.toISOString();
};

function ColumnHeader({ name, count, points }: { name: string; count: number; points: number }) {
  return (
    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase dark:text-slate-300">
      <span>
        {name} <span className="font-normal text-slate-400">{count}</span>
      </span>
      {points > 0 && (
        <span className="rounded-full bg-slate-200 px-1.5 font-normal dark:bg-slate-700">
          {points} pts
        </span>
      )}
    </div>
  );
}
const pts = (xs: Issue[]) => xs.reduce((s, i) => s + (i.estimate ?? 0), 0);

export function ProjectBoardPage() {
  const { key } = useParams({ strict: false }) as { key: string };
  const { data: project, error } = useQuery({
    queryKey: ['project', key],
    queryFn: () => api.projects.byKey(key),
    retry: false,
  });
  const statuses = useStatuses();
  const [showAllDone, setShowAllDone] = useState(false);
  const [doneSince] = useState(doneWindowStart);
  // Old done issues are filtered on the server so long-lived projects stay fast.
  const { data: cards = [] } = useIssues(
    {
      projectIds: project ? [project.id] : [],
      includeArchived: true,
      ...(showAllDone ? {} : { doneSince }),
    },
    !!project,
  );
  // Epics are fetched separately so swimlanes/filters work even for long-done epics.
  const { data: epicList = [] } = useIssues(
    { projectIds: project ? [project.id] : [], includeArchived: true, types: ['epic'] },
    !!project,
  );
  const issues = useMemo(() => {
    const seen = new Set(cards.map((i) => i.id));
    return [...cards, ...epicList.filter((e) => !seen.has(e.id))];
  }, [cards, epicList]);
  const move = useMoveIssue();
  const [filters, setFilters] = useState<BoardFilterState>(EMPTY_FILTERS);
  const [lanes, setLanes] = useState(false);

  useEffect(() => {
    if (project) lastProjectId.set(project.id);
  }, [project]);

  const byId = useMemo(() => new Map(issues.map((i) => [i.id, i])), [issues]);
  const epics = useMemo(() => issues.filter((i) => i.type === 'epic'), [issues]);
  const { forProject } = statuses;
  const cols: Status[] = useMemo(
    () => (project ? forProject(project.id) : []),
    [project, forProject],
  );
  const visible = useMemo(
    () =>
      applyBoardFilters(
        issues.filter((i) => i.type !== 'epic'),
        filters,
        byId,
      ),
    [issues, filters, byId],
  );
  const ordered = useMemo(
    () => cols.flatMap((s) => visible.filter((i) => i.statusId === s.id)),
    [cols, visible],
  );
  useSelectableIssues(ordered);

  if (error) return <p className="p-6 text-sm">Project not found.</p>;
  if (!project) return null;

  const laneKeys: (number | null)[] = lanes ? [...epics.map((e) => e.id), null] : [null];
  const parentKey = (i: Issue) =>
    i.type === 'subtask' && i.parentId ? byId.get(i.parentId)?.key : undefined;

  const onMove = (m: {
    id: number;
    toContainer: string;
    prevId: number | null;
    nextId: number | null;
  }) => {
    const statusId = Number(m.toContainer.split(':').pop());
    return move.mutateAsync({ id: m.id, input: { statusId, prevId: m.prevId, nextId: m.nextId } });
  };

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-3 flex items-center gap-3">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: project.color }} />
        <h1 className="text-xl font-bold">{project.name} board</h1>
        {project.archivedAt && (
          <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-800">Archived</span>
        )}
        <span className="flex-1" />
        <Link to="/p/$key/settings" params={{ key: project.key }} className="btn">
          Settings
        </Link>
      </div>
      <BoardFilters
        value={filters}
        onChange={setFilters}
        epics={epics}
        extra={
          <>
            {epics.length > 0 && (
              <label className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={lanes}
                  onChange={(e) => setLanes(e.target.checked)}
                />{' '}
                Swimlanes by epic
              </label>
            )}
            <label className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                checked={showAllDone}
                onChange={(e) => setShowAllDone(e.target.checked)}
              />{' '}
              Show all done
            </label>
          </>
        }
      />
      <div className="flex flex-col gap-6">
        {laneKeys.map((lane) => {
          const laneIssues = lanes ? visible.filter((i) => epicOf(i, byId) === lane) : visible;
          if (lanes && laneIssues.length === 0) return null;
          const containers: ListContainer[] = cols.map((s) => {
            const xs = laneIssues.filter((i) => i.statusId === s.id);
            return {
              id: `${lane ?? 'all'}:${s.id}`,
              header: <ColumnHeader name={s.name} count={xs.length} points={pts(xs)} />,
              issues: xs,
            };
          });
          const epic = lane !== null ? byId.get(lane) : undefined;
          return (
            <div key={lane ?? 'none'}>
              {lanes && (
                <h2 className="mb-2 text-sm font-semibold">
                  {epic ? `${epic.key} ${epic.title}` : 'No epic'}
                </h2>
              )}
              <SortableLists
                containers={containers}
                layout="columns"
                onMove={onMove}
                renderItem={(i, dragging) => (
                  <IssueCard issue={i} parentKey={parentKey(i)} dragging={dragging} />
                )}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SprintBoardPage() {
  const statuses = useStatuses();
  const sprint = (useSprints().data ?? []).find((s) => s.state === 'active');
  const { data: issues = [] } = useIssues({ sprint: 'active' }, !!sprint);
  const move = useMoveIssue();
  const [filters, setFilters] = useState<BoardFilterState>(EMPTY_FILTERS);
  const byId = useMemo(() => new Map(issues.map((i) => [i.id, i])), [issues]);
  const visible = useMemo(
    () =>
      applyBoardFilters(
        issues.filter((i) => i.type !== 'epic'),
        filters,
        byId,
      ),
    [issues, filters, byId],
  );
  const catOf = (i: Issue): StatusCategory => statuses.byId.get(i.statusId)?.category ?? 'todo';
  const ordered = useMemo(
    () =>
      STATUS_CATEGORIES.flatMap((c) =>
        visible.filter((i) => (statuses.byId.get(i.statusId)?.category ?? 'todo') === c),
      ),
    [visible, statuses.byId],
  );
  useSelectableIssues(ordered);

  if (!sprint) {
    return (
      <div className="p-6">
        <h1 className="mb-2 text-xl font-bold">Sprint board</h1>
        <p className="text-sm text-slate-500">
          No active sprint. Plan and start one from the{' '}
          <Link to="/backlog" className="text-indigo-600 underline">
            Backlog
          </Link>
          .
        </p>
      </div>
    );
  }

  const containers: ListContainer[] = STATUS_CATEGORIES.map((c) => {
    const xs = visible.filter((i) => catOf(i) === c);
    return {
      id: c,
      header: <ColumnHeader name={CATEGORY_LABEL[c]} count={xs.length} points={pts(xs)} />,
      issues: xs,
    };
  });

  const total = pts(issues.filter((i) => i.type !== 'subtask'));
  const done = pts(issues.filter((i) => i.type !== 'subtask' && catOf(i) === 'done'));

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-1 flex items-baseline gap-3">
        <h1 className="text-xl font-bold">{sprint.name}</h1>
        <span className="text-sm text-slate-500">
          {sprint.startDate ?? '?'} → {sprint.endDate ?? '?'} · {done}/{total} pts done
        </span>
      </div>
      {sprint.goal && (
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">🎯 {sprint.goal}</p>
      )}
      <BoardFilters value={filters} onChange={setFilters} epics={[]} />
      <SortableLists
        containers={containers}
        layout="columns"
        renderItem={(i, dragging) => (
          <IssueCard
            issue={i}
            showProject
            dragging={dragging}
            parentKey={i.type === 'subtask' && i.parentId ? byId.get(i.parentId)?.key : undefined}
          />
        )}
        onMove={(m, issue) => {
          const cat = m.toContainer as StatusCategory;
          const current = statuses.byId.get(issue.statusId);
          const statusId =
            current?.category === cat ? current.id : statuses.firstIn(issue.projectId, cat)?.id;
          return move.mutateAsync({
            id: m.id,
            input: { ...(statusId ? { statusId } : {}), prevId: m.prevId, nextId: m.nextId },
          });
        }}
      />
    </div>
  );
}
