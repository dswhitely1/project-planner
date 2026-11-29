import { addDays, type Issue, type Sprint } from '@planner/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { IssueRow } from '../../components/IssueRow';
import { Modal } from '../../components/Modal';
import { useConfirm } from '../../components/dialogs';
import { SortableLists, type ListContainer } from '../../components/SortableLists';
import { api } from '../../lib/api';
import {
  invalidateIssues,
  keys,
  todayLocal,
  useIssues,
  useMoveIssue,
  useProjects,
  useSprints,
  useStatuses,
} from '../../lib/queries';
import { useSelectableIssues } from '../../lib/selection';
import { toast, toastError } from '../../lib/toast';

/** Earlier of: 30 days ago, or the active sprint's start (start of day, ISO). Stable within a day. */
function backlogDoneSince(activeStart: string | null | undefined): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 30);
  const monthAgo = d.toISOString();
  const sprintStart = activeStart ? new Date(`${activeStart}T00:00:00`).toISOString() : monthAgo;
  return sprintStart < monthAgo ? sprintStart : monthAgo;
}

const pts = (xs: Issue[]) => xs.reduce((s, i) => s + (i.estimate ?? 0), 0);

export function BacklogPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const sprints = (useSprints().data ?? []).filter((s) => s.state !== 'closed');
  const projects = useProjects().data ?? [];
  const statuses = useStatuses();
  const [projectFilter, setProjectFilter] = useState<number | ''>('');
  const [hideDone, setHideDone] = useState(true);
  // With "Hide done", long-finished issues are filtered on the server. Done issues
  // completed since the active sprint started (or in the last 30 days) are still
  // fetched so sprint point totals stay right.
  const activeStart = sprints.find((s) => s.state === 'active')?.startDate;
  const doneSince = backlogDoneSince(activeStart);
  const { data: issues = [] } = useIssues({
    types: ['story', 'task', 'bug'],
    ...(projectFilter ? { projectIds: [projectFilter] } : {}),
    ...(hideDone ? { doneSince } : {}),
  });
  const move = useMoveIssue();
  const [closing, setClosing] = useState<Sprint | null>(null);
  const [editing, setEditing] = useState<Sprint | 'new' | null>(null);

  const statusById = statuses.byId;
  const isDone = (i: Issue) => statusById.get(i.statusId)?.category === 'done';
  const visible = useMemo(
    () => issues.filter((i) => !hideDone || statusById.get(i.statusId)?.category !== 'done'),
    [issues, hideDone, statusById],
  );

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: keys.sprints });
    invalidateIssues(qc);
  };
  const start = useMutation({
    mutationFn: api.sprints.start,
    onSuccess: refresh,
    onError: toastError,
  });
  const remove = useMutation({
    mutationFn: api.sprints.remove,
    onSuccess: refresh,
    onError: toastError,
  });

  const sections = [...sprints.map((s) => ({ sprint: s as Sprint | null })), { sprint: null }];
  const ordered = sections.flatMap(({ sprint }) =>
    visible.filter((i) => i.sprintId === (sprint?.id ?? null)),
  );
  useSelectableIssues(ordered);
  const hasActive = sprints.some((s) => s.state === 'active');

  const containers: ListContainer[] = sections.map(({ sprint }) => {
    const xs = visible.filter((i) => i.sprintId === (sprint?.id ?? null));
    const all = issues.filter((i) => i.sprintId === (sprint?.id ?? null));
    return {
      id: sprint ? `sprint:${sprint.id}` : 'backlog',
      issues: xs,
      emptyText: sprint ? 'Drag issues here to plan this sprint' : 'Backlog is empty',
      header: sprint ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{sprint.name}</span>
          {sprint.state === 'active' && (
            <span className="rounded bg-green-100 px-1.5 text-xs font-semibold text-green-800 dark:bg-green-900 dark:text-green-200">
              ACTIVE
            </span>
          )}
          <span className="text-xs text-slate-500">
            {sprint.startDate ?? '—'} → {sprint.endDate ?? '—'} · {all.length} issues · {pts(all)}{' '}
            pts
            {sprint.state === 'active' && ` · ${pts(all.filter(isDone))} done`}
          </span>
          {sprint.goal && <span className="text-xs text-slate-500">🎯 {sprint.goal}</span>}
          <span className="flex-1" />
          <button className="btn" onClick={() => setEditing(sprint)}>
            Edit
          </button>
          {sprint.state === 'planned' && (
            <>
              <button
                className="btn-primary"
                disabled={hasActive}
                title={hasActive ? 'Close the active sprint first' : undefined}
                onClick={() => start.mutate(sprint.id)}
              >
                Start sprint
              </button>
              <button
                className="btn-danger"
                onClick={() =>
                  void confirm({
                    title: `Delete ${sprint.name}?`,
                    message: 'Its issues return to the backlog.',
                    confirmLabel: 'Delete',
                    danger: true,
                  }).then((ok) => ok && remove.mutate(sprint.id))
                }
              >
                Delete
              </button>
            </>
          )}
          {sprint.state === 'active' && (
            <button className="btn-primary" onClick={() => setClosing(sprint)}>
              Complete sprint
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span className="font-semibold">Backlog</span>
          <span className="text-xs text-slate-500">
            {all.length} issues · {pts(all)} pts
          </span>
        </div>
      ),
    };
  });

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Backlog</h1>
        <select
          aria-label="Project filter"
          className="input"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value ? Number(e.target.value) : '')}
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={hideDone}
            onChange={(e) => setHideDone(e.target.checked)}
          />{' '}
          Hide done
        </label>
        <span className="flex-1" />
        <button className="btn-primary" onClick={() => setEditing('new')}>
          + Create sprint
        </button>
      </div>
      <p className="mb-3 text-xs text-slate-500">
        Epics and subtasks aren’t listed here: subtasks move with their parent issue.
      </p>
      <SortableLists
        containers={containers}
        layout="stack"
        renderItem={(i) => <IssueRow issue={i} />}
        onMove={(m) => {
          const sprintId = m.toContainer === 'backlog' ? null : Number(m.toContainer.split(':')[1]);
          return move.mutateAsync({
            id: m.id,
            input: { sprintId, prevId: m.prevId, nextId: m.nextId },
          });
        }}
      />
      {closing && (
        <CloseSprintDialog
          sprint={closing}
          targets={sprints.filter((s) => s.state === 'planned')}
          onClose={() => setClosing(null)}
          onDone={refresh}
        />
      )}
      {editing && (
        <SprintDialog
          sprint={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={refresh}
        />
      )}
    </div>
  );
}

function CloseSprintDialog({
  sprint,
  targets,
  onClose,
  onDone,
}: {
  sprint: Sprint;
  targets: Sprint[];
  onClose: () => void;
  onDone: () => void;
}) {
  // Counted from the server across all projects and types, independent of the
  // backlog's filters. Mirrors the server: an issue moves if it or any of its
  // subtasks is unfinished.
  const { data: open, isLoading } = useIssues({
    sprint: sprint.id,
    statusCategories: ['todo', 'in_progress'],
    includeArchived: true,
  });
  const unfinished = new Set(
    (open ?? []).map((i) => (i.type === 'subtask' && i.parentId !== null ? i.parentId : i.id)),
  ).size;
  const [moveTo, setMoveTo] = useState<string>(targets[0] ? String(targets[0].id) : '');
  const close = useMutation({
    mutationFn: () => api.sprints.close(sprint.id, moveTo ? Number(moveTo) : null),
    onSuccess: (r) => {
      toast(`${sprint.name} completed${r.moved ? `; moved ${r.moved} unfinished issue(s)` : ''}`);
      onDone();
      onClose();
    },
    onError: toastError,
  });
  return (
    <Modal open onClose={onClose} title={`Complete ${sprint.name}`}>
      <div className="flex flex-col gap-3 text-sm">
        {isLoading ? (
          <p className="text-slate-500">Checking unfinished work…</p>
        ) : unfinished === 0 ? (
          <p>All issues are done. Nice work.</p>
        ) : (
          <label className="flex flex-col gap-1">
            {unfinished} unfinished issue(s). Move them to:
            <select
              aria-label="Move unfinished to"
              className="input"
              value={moveTo}
              onChange={(e) => setMoveTo(e.target.value)}
            >
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
              <option value="">Backlog</option>
            </select>
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={close.isPending || isLoading}
            onClick={() => close.mutate()}
          >
            Complete sprint
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Defaults a new sprint to the coming Monday–Sunday week. */
function nextWeek(): { start: string; end: string } {
  const today = todayLocal();
  const dow = new Date(`${today}T12:00:00`).getDay(); // 0 = Sun
  const toMonday = dow === 1 ? 0 : (8 - dow) % 7;
  const start = addDays(today, toMonday);
  return { start, end: addDays(start, 6) };
}

function SprintDialog({
  sprint,
  onClose,
  onDone,
}: {
  sprint: Sprint | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const def = nextWeek();
  const [name, setName] = useState(sprint?.name ?? `Week of ${def.start}`);
  const [goal, setGoal] = useState(sprint?.goal ?? '');
  const [startDate, setStart] = useState(sprint ? (sprint.startDate ?? '') : def.start);
  const [endDate, setEnd] = useState(sprint ? (sprint.endDate ?? '') : def.end);
  const save = useMutation({
    mutationFn: () => {
      const input = {
        name: name.trim(),
        goal,
        startDate: startDate || null,
        endDate: endDate || null,
      };
      return sprint ? api.sprints.update(sprint.id, input) : api.sprints.create(input);
    },
    onSuccess: () => {
      onDone();
      onClose();
    },
    onError: toastError,
  });
  return (
    <Modal open onClose={onClose} title={sprint ? `Edit ${sprint.name}` : 'Create sprint'}>
      <form
        className="flex flex-col gap-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) save.mutate();
        }}
      >
        <label className="flex flex-col gap-1">
          Name
          <input
            className="input"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          Goal
          <input className="input" value={goal} onChange={(e) => setGoal(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            Start
            <input
              type="date"
              className="input"
              value={startDate}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            End
            <input
              type="date"
              className="input"
              value={endDate}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!name.trim() || save.isPending}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
