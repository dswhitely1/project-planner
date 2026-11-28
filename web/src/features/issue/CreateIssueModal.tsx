import { ISSUE_TYPES, PRIORITIES, type IssueType, type Priority } from '@planner/shared';
import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { lastProjectId } from '../../lib/prefs';
import { useCreateIssue, useIssues, useProjects, useSprints } from '../../lib/queries';
import { toast } from '../../lib/toast';
import { PARENT_TYPES } from './fields';
import { useIssuePanel } from './panel-state';

interface Props {
  open: boolean;
  onClose: () => void;
  defaultProjectKey?: string;
}

export function CreateIssueModal({ open, onClose, defaultProjectKey }: Props) {
  const projects = useProjects().data ?? [];
  return (
    <Modal open={open} onClose={onClose} title="Create issue" wide>
      {projects.length === 0 ? (
        <p className="text-sm">Create a project first (the + next to Projects in the sidebar).</p>
      ) : (
        // Mounted fresh each time the dialog opens, so defaults are recomputed.
        <CreateIssueForm
          onClose={onClose}
          initialProjectId={(projects.find((p) => p.key === defaultProjectKey) ?? projects[0]!).id}
        />
      )}
    </Modal>
  );
}

function CreateIssueForm({
  onClose,
  initialProjectId,
}: {
  onClose: () => void;
  initialProjectId: number;
}) {
  const projects = useProjects().data ?? [];
  const sprints = (useSprints().data ?? []).filter((s) => s.state !== 'closed');
  const create = useCreateIssue();
  const panel = useIssuePanel();
  const [projectId, setProjectId] = useState<number | null>(initialProjectId);
  const [type, setType] = useState<IssueType>('task');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [plannedDate, setPlannedDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [sprintId, setSprintId] = useState('');
  const [parentId, setParentId] = useState('');
  const [another, setAnother] = useState(false);

  const parentTypes = PARENT_TYPES[type];
  const parents = useIssues(
    {
      projectIds: projectId ? [projectId] : [],
      types: parentTypes.length ? parentTypes : ['epic'],
    },
    !!projectId && parentTypes.length > 0,
  ).data;

  const reset = () => {
    setTitle('');
    setDescription('');
    setParentId('');
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    if (type === 'subtask' && !parentId) {
      toast('Choose a parent for the subtask', 'error');
      return;
    }
    create.mutate(
      {
        projectId,
        type,
        title: title.trim(),
        description,
        priority,
        plannedDate: plannedDate || null,
        dueDate: dueDate || null,
        ...(type !== 'subtask' ? { sprintId: sprintId ? Number(sprintId) : null } : {}),
        parentId: parentId ? Number(parentId) : null,
      },
      {
        onSuccess: (issue) => {
          lastProjectId.set(projectId);
          toast(`Created ${issue.key}`);
          reset();
          if (!another) {
            onClose();
            panel.open(issue.key);
          }
        },
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Project
          <select
            className="input"
            value={projectId ?? ''}
            onChange={(e) => {
              setProjectId(Number(e.target.value));
              setParentId('');
            }}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.key})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Type
          <select
            className="input"
            value={type}
            onChange={(e) => {
              setType(e.target.value as IssueType);
              setParentId('');
            }}
          >
            {ISSUE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Title
        <input
          className="input"
          autoFocus
          required
          maxLength={255}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Description
        <textarea
          className="input min-h-20 font-mono"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Priority
          <select
            className="input"
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        {parentTypes.length > 0 && (
          <label className="flex flex-col gap-1 text-sm">
            Parent {type === 'subtask' ? '(required)' : ''}
            <select
              className="input"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
            >
              <option value="">{type === 'subtask' ? 'Choose…' : 'None'}</option>
              {parents?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} {p.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm">
          Planned for
          <input
            type="date"
            className="input"
            value={plannedDate}
            onChange={(e) => setPlannedDate(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Due
          <input
            type="date"
            className="input"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </label>
        {type !== 'subtask' && (
          <label className="flex flex-col gap-1 text-sm">
            Sprint
            <select
              className="input"
              value={sprintId}
              onChange={(e) => setSprintId(e.target.value)}
            >
              <option value="">Backlog</option>
              {sprints.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.state})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={another} onChange={(e) => setAnother(e.target.checked)} />
          Create another
        </label>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={create.isPending}>
            Create
          </button>
        </div>
      </div>
    </form>
  );
}
