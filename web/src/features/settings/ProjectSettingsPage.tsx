import { STATUS_CATEGORIES, type Status, type StatusCategory } from '@planner/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { CATEGORY_LABEL, LabelChip } from '../../components/badges';
import { DraftInput } from '../../components/DraftInput';
import { useConfirm } from '../../components/dialogs';
import { ApiError, api } from '../../lib/api';
import { invalidateIssues, keys, useLabels, useStatuses } from '../../lib/queries';
import { toast, toastError } from '../../lib/toast';

export function ProjectSettingsPage() {
  const { key } = useParams({ strict: false }) as { key: string };
  const qc = useQueryClient();
  const { data: project } = useQuery({
    queryKey: ['project', key],
    queryFn: () => api.projects.byKey(key),
  });
  const statuses = useStatuses();
  const [name, setName] = useState<string | null>(null);

  const refreshProject = () => {
    void qc.invalidateQueries({ queryKey: ['project', key] });
    void qc.invalidateQueries({ queryKey: ['projects'] });
  };
  const updateProject = useMutation({
    mutationFn: (input: { name?: string; color?: string }) =>
      api.projects.update(project!.id, input),
    onSuccess: () => {
      refreshProject();
      toast('Project saved');
    },
    onError: toastError,
  });
  const archive = useMutation({
    mutationFn: () =>
      project!.archivedAt ? api.projects.unarchive(project!.id) : api.projects.archive(project!.id),
    onSuccess: () => {
      refreshProject();
      invalidateIssues(qc);
    },
    onError: toastError,
  });

  if (!project) return null;
  const cols = statuses.forProject(project.id);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold">{project.name} settings</h1>
        <span className="font-mono text-sm text-slate-500">{project.key}</span>
        <span className="flex-1" />
        <Link to="/p/$key" params={{ key }} className="btn">
          ← Board
        </Link>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Details</h2>
        <div className="flex flex-wrap items-center gap-3">
          <input
            aria-label="Project name"
            className="input w-64"
            value={name ?? project.name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            aria-label="Project color"
            type="color"
            value={project.color}
            onChange={(e) => updateProject.mutate({ color: e.target.value })}
          />
          <button
            className="btn-primary"
            disabled={!name?.trim() || name === project.name}
            onClick={() => updateProject.mutate({ name: name!.trim() })}
          >
            Save
          </button>
        </div>
      </section>

      <StatusEditor projectId={project.id} cols={cols} />
      <LabelsEditor />

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">{project.archivedAt ? 'Unarchive' : 'Archive'}</h2>
        <p className="text-sm text-slate-500">
          Archived projects are hidden from navigation, boards, the backlog and Today. Nothing is
          deleted.
        </p>
        <div>
          <button
            className={project.archivedAt ? 'btn' : 'btn-danger'}
            onClick={() => archive.mutate()}
          >
            {project.archivedAt ? 'Unarchive project' : 'Archive project'}
          </button>
        </div>
      </section>
    </div>
  );
}

function StatusEditor({ projectId, cols }: { projectId: number; cols: Status[] }) {
  const qc = useQueryClient();
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<StatusCategory>('in_progress');
  const [deleting, setDeleting] = useState<{ status: Status; count: number } | null>(null);
  const [reassignTo, setReassignTo] = useState<number | ''>('');
  const done = () => {
    void qc.invalidateQueries({ queryKey: keys.statuses });
    invalidateIssues(qc);
  };
  const create = useMutation({
    mutationFn: () => api.statuses.create(projectId, { name: newName.trim(), category: newCat }),
    onSuccess: () => {
      setNewName('');
      done();
    },
    onError: toastError,
  });
  const update = useMutation({
    mutationFn: (v: { id: number; name?: string; category?: StatusCategory }) =>
      api.statuses.update(v.id, v),
    onSuccess: done,
    onError: toastError,
  });
  const reorder = useMutation({
    mutationFn: (ids: number[]) => api.statuses.reorder(projectId, ids),
    onSuccess: done,
    onError: toastError,
  });
  const remove = useMutation({
    mutationFn: (v: { id: number; reassignTo?: number }) => api.statuses.remove(v.id, v.reassignTo),
    onSuccess: () => {
      setDeleting(null);
      done();
    },
    onError: (e, v) => {
      if (e instanceof ApiError && e.code === 'status_in_use') {
        const status = cols.find((s) => s.id === v.id)!;
        setDeleting({ status, count: (e.details as { count: number }).count });
        setReassignTo(cols.find((s) => s.id !== v.id)?.id ?? '');
      } else toastError(e);
    },
  });
  const swap = (i: number, j: number) => {
    const ids = cols.map((s) => s.id);
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    reorder.mutate(ids);
  };

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">Board columns</h2>
      <p className="text-sm text-slate-500">
        Each column maps to a category. Every project needs at least one column per category.
      </p>
      <div className="flex flex-col gap-1">
        {cols.map((s, i) => (
          <div key={s.id} className="flex items-center gap-2">
            <button
              className="btn"
              aria-label={`Move ${s.name} up`}
              disabled={i === 0}
              onClick={() => swap(i, i - 1)}
            >
              ↑
            </button>
            <button
              className="btn"
              aria-label={`Move ${s.name} down`}
              disabled={i === cols.length - 1}
              onClick={() => swap(i, i + 1)}
            >
              ↓
            </button>
            <DraftInput
              aria-label={`Status name ${s.name}`}
              className="input w-48"
              value={s.name}
              onCommit={(draft) => {
                const v = draft.trim();
                if (!v) return false;
                if (v !== s.name) update.mutate({ id: s.id, name: v });
              }}
            />
            <select
              aria-label={`Category of ${s.name}`}
              className="input"
              value={s.category}
              onChange={(e) =>
                update.mutate({ id: s.id, category: e.target.value as StatusCategory })
              }
            >
              {STATUS_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
            <button className="btn-danger" onClick={() => remove.mutate({ id: s.id })}>
              Delete
            </button>
          </div>
        ))}
      </div>
      {deleting && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
          {deleting.count} issue(s) are in “{deleting.status.name}”. Move them to{' '}
          <select
            aria-label="Reassign to"
            className="input"
            value={reassignTo}
            onChange={(e) => setReassignTo(Number(e.target.value))}
          >
            {cols
              .filter((s) => s.id !== deleting.status.id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>{' '}
          and delete?{' '}
          <button
            className="btn-danger"
            disabled={!reassignTo}
            onClick={() =>
              remove.mutate({ id: deleting.status.id, reassignTo: Number(reassignTo) })
            }
          >
            Move & delete
          </button>{' '}
          <button className="btn" onClick={() => setDeleting(null)}>
            Cancel
          </button>
        </div>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (newName.trim()) create.mutate();
        }}
      >
        <input
          aria-label="New status name"
          className="input w-48"
          placeholder="New column…"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <select
          aria-label="New status category"
          className="input"
          value={newCat}
          onChange={(e) => setNewCat(e.target.value as StatusCategory)}
        >
          {STATUS_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
        <button className="btn-primary" disabled={!newName.trim()}>
          Add column
        </button>
      </form>
    </section>
  );
}

function LabelsEditor() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const labels = useLabels().data ?? [];
  const [name, setName] = useState('');
  const [color, setColor] = useState('#64748b');
  const done = () => {
    void qc.invalidateQueries({ queryKey: keys.labels });
    invalidateIssues(qc);
  };
  const create = useMutation({
    mutationFn: () => api.labels.create({ name: name.trim(), color }),
    onSuccess: () => {
      setName('');
      done();
    },
    onError: toastError,
  });
  const remove = useMutation({
    mutationFn: api.labels.remove,
    onSuccess: done,
    onError: toastError,
  });
  const update = useMutation({
    mutationFn: (v: { id: number; color: string }) => api.labels.update(v.id, { color: v.color }),
    onSuccess: done,
    onError: toastError,
  });
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">
        Labels <span className="text-xs font-normal text-slate-500">(shared by all projects)</span>
      </h2>
      <div className="flex flex-wrap gap-2">
        {labels.map((l) => (
          <span key={l.id} className="flex items-center gap-1">
            <LabelChip name={l.name} color={l.color} />
            <input
              aria-label={`Color of ${l.name}`}
              type="color"
              className="h-5 w-5"
              value={l.color}
              onChange={(e) => update.mutate({ id: l.id, color: e.target.value })}
            />
            <button
              aria-label={`Delete label ${l.name}`}
              className="text-xs text-slate-400 hover:text-red-600"
              onClick={() =>
                void confirm({
                  title: `Delete label “${l.name}”?`,
                  message: 'It will be removed from all issues.',
                  confirmLabel: 'Delete',
                  danger: true,
                }).then((ok) => ok && remove.mutate(l.id))
              }
            >
              ✕
            </button>
          </span>
        ))}
        {labels.length === 0 && <span className="text-sm text-slate-400">No labels yet.</span>}
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate();
        }}
      >
        <input
          aria-label="New label name"
          className="input w-48"
          placeholder="New label…"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          aria-label="New label color"
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
        <button className="btn-primary" disabled={!name.trim()}>
          Add label
        </button>
      </form>
    </section>
  );
}
