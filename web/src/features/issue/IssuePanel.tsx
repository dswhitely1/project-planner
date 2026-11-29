import {
  ISSUE_TYPES,
  PRIORITIES,
  addDays,
  type Issue,
  type IssueType,
  type UpdateIssueInput,
} from '@planner/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { LabelChip, PriorityIcon, TypeIcon } from '../../components/badges';
import { IssueRow } from '../../components/IssueRow';
import { Markdown } from '../../components/Markdown';
import { api } from '../../lib/api';
import {
  invalidateIssues,
  keys,
  todayLocal,
  useCreateIssue,
  useIssue,
  useIssues,
  useLabels,
  useProjects,
  useSprints,
  useStatuses,
  useUpdateIssue,
} from '../../lib/queries';
import { toastError } from '../../lib/toast';
import { PARENT_TYPES } from './fields';

export function IssuePanel({ issueKey, onClose }: { issueKey: string; onClose: () => void }) {
  const { data: issue, error, isLoading } = useIssue(issueKey);
  return (
    <aside
      aria-label="Issue details"
      className="flex w-[30rem] shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-950"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-slate-800">
        <span className="font-mono text-sm text-slate-500">{issueKey}</span>
        <button className="btn" onClick={onClose} aria-label="Close panel" title="Close (Esc)">
          ✕
        </button>
      </div>
      {isLoading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
      {error && <p className="p-4 text-sm text-red-600">Issue not found.</p>}
      {issue && <IssueDetail key={issue.id} issue={issue} onDeleted={onClose} />}
    </aside>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm">
      <span className="text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function IssueDetail({ issue, onDeleted }: { issue: Issue; onDeleted: () => void }) {
  const qc = useQueryClient();
  const update = useUpdateIssue();
  const statuses = useStatuses();
  const allSprints = useSprints().data ?? [];
  const sprints = allSprints.filter((s) => s.state !== 'closed' || s.id === issue.sprintId);
  const labels = useLabels().data ?? [];
  const project = (useProjects(true).data ?? []).find((p) => p.id === issue.projectId);

  const save = (patch: UpdateIssueInput) => update.mutate({ id: issue.id, patch });
  const [convertingToSubtask, setConvertingToSubtask] = useState(false);
  const subtaskParents = useIssues(
    { projectIds: [issue.projectId], types: ['story', 'task', 'bug'] },
    convertingToSubtask,
  ).data?.filter((i) => i.id !== issue.id);
  const currentSprint = allSprints.find((s) => s.id === issue.sprintId);
  const lockedInClosedSprint =
    currentSprint?.state === 'closed' && statuses.byId.get(issue.statusId)?.category === 'done';
  const parentTypes = PARENT_TYPES[issue.type];
  const parentCandidates = useIssues(
    {
      projectIds: [issue.projectId],
      types: parentTypes.length ? parentTypes : ['epic'],
      limit: 500,
    },
    parentTypes.length > 0,
  ).data?.filter((i) => i.id !== issue.id);

  const remove = useMutation({
    mutationFn: () => api.issues.remove(issue.id),
    onSuccess: () => {
      invalidateIssues(qc);
      onDeleted();
    },
    onError: toastError,
  });

  return (
    <div className="flex flex-col gap-4 p-4">
      <input
        key={issue.title}
        data-panel-title
        aria-label="Title"
        className="w-full rounded border border-transparent bg-transparent px-1 text-lg font-semibold hover:border-slate-300 focus:border-indigo-500 focus:outline-none dark:hover:border-slate-700"
        defaultValue={issue.title}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v && v !== issue.title) save({ title: v });
          else e.target.value = issue.title;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.currentTarget.value = issue.title;
            e.currentTarget.blur();
          }
        }}
      />
      <div className="text-xs text-slate-500">{project?.name}</div>

      <div className="flex flex-col gap-2">
        <Field label="Status">
          <select
            className="input"
            value={issue.statusId}
            onChange={(e) => save({ statusId: Number(e.target.value) })}
          >
            {statuses.forProject(issue.projectId).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Type">
          <select
            className="input"
            value={convertingToSubtask ? 'subtask' : issue.type}
            onChange={(e) => {
              const next = e.target.value as IssueType;
              if (next === 'subtask') {
                // A subtask needs a story/task/bug parent: pick one first.
                setConvertingToSubtask(true);
                return;
              }
              setConvertingToSubtask(false);
              // Epics are top-level; an ex-subtask's parent (story/task/bug) isn't
              // a valid parent for its new type. Clear the parent in the same patch.
              const clearParent = next === 'epic' || issue.type === 'subtask';
              save(clearParent ? { type: next, parentId: null } : { type: next });
            }}
          >
            {ISSUE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        {convertingToSubtask && (
          <Field label="Subtask of">
            <div className="flex gap-1">
              <select
                aria-label="New parent"
                className="input flex-1"
                defaultValue=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  setConvertingToSubtask(false);
                  save({ type: 'subtask', parentId: Number(e.target.value) });
                }}
              >
                <option value="">Choose a parent…</option>
                {subtaskParents?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} {p.title}
                  </option>
                ))}
              </select>
              <button className="btn" type="button" onClick={() => setConvertingToSubtask(false)}>
                Cancel
              </button>
            </div>
          </Field>
        )}
        <Field label="Priority">
          <div className="flex items-center gap-2">
            <PriorityIcon priority={issue.priority} />
            <select
              className="input flex-1"
              value={issue.priority}
              onChange={(e) => save({ priority: e.target.value as Issue['priority'] })}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </Field>
        <Field label="Planned for">
          <div className="flex gap-1">
            <input
              type="date"
              className="input flex-1"
              value={issue.plannedDate ?? ''}
              onChange={(e) => save({ plannedDate: e.target.value || null })}
            />
            <button
              className="btn"
              type="button"
              onClick={() => save({ plannedDate: todayLocal() })}
            >
              Today
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => save({ plannedDate: addDays(todayLocal(), 1) })}
            >
              Tmrw
            </button>
          </div>
        </Field>
        <Field label="Due">
          <input
            type="date"
            className="input"
            value={issue.dueDate ?? ''}
            onChange={(e) => save({ dueDate: e.target.value || null })}
          />
        </Field>
        <Field label="Sprint">
          <select
            className="input"
            value={issue.sprintId ?? ''}
            disabled={issue.type === 'subtask' || lockedInClosedSprint}
            title={
              issue.type === 'subtask'
                ? 'Subtasks follow their parent’s sprint'
                : lockedInClosedSprint
                  ? 'Done issues stay in their closed sprint’s record'
                  : undefined
            }
            onChange={(e) => save({ sprintId: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">Backlog</option>
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.state})
              </option>
            ))}
          </select>
        </Field>
        {parentTypes.length > 0 && (
          <Field label="Parent">
            <select
              className="input"
              value={issue.parentId ?? ''}
              onChange={(e) => save({ parentId: e.target.value ? Number(e.target.value) : null })}
            >
              {issue.type !== 'subtask' && <option value="">None</option>}
              {issue.type === 'subtask' && issue.parentId === null && (
                <option value="">Choose…</option>
              )}
              {parentCandidates?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} {p.title}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Estimate">
          <input
            type="number"
            min={0}
            step="0.5"
            className="input w-24"
            defaultValue={issue.estimate ?? ''}
            onBlur={(e) => {
              const v = e.target.value === '' ? null : Number(e.target.value);
              if (v !== issue.estimate) save({ estimate: v });
            }}
          />
        </Field>
        <Field label="Labels">
          <details className="relative">
            <summary className="flex min-h-7 cursor-pointer list-none flex-wrap items-center gap-1">
              {issue.labelIds.length === 0 && <span className="text-sm text-slate-400">None</span>}
              {issue.labelIds.map((id) => {
                const l = labels.find((x) => x.id === id);
                return l ? <LabelChip key={id} name={l.name} color={l.color} /> : null;
              })}
            </summary>
            <div className="absolute z-10 mt-1 max-h-60 w-56 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {labels.length === 0 && (
                <p className="text-xs text-slate-400">Create labels in project settings.</p>
              )}
              {labels.map((l) => (
                <label key={l.id} className="flex items-center gap-2 py-0.5 text-sm">
                  <input
                    type="checkbox"
                    checked={issue.labelIds.includes(l.id)}
                    onChange={(e) =>
                      save({
                        labelIds: e.target.checked
                          ? [...issue.labelIds, l.id]
                          : issue.labelIds.filter((x) => x !== l.id),
                      })
                    }
                  />
                  <LabelChip name={l.name} color={l.color} />
                </label>
              ))}
            </div>
          </details>
        </Field>
      </div>

      <Description issue={issue} onSave={(description) => save({ description })} />
      <Children issue={issue} />
      <Comments issueId={issue.id} />
      <ActivityList issueId={issue.id} />

      <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
        <button
          className="btn-danger"
          onClick={() => {
            const extra =
              issue.type === 'epic'
                ? ' Child issues will be detached.'
                : ' Its subtasks and comments will be deleted too.';
            if (confirm(`Delete ${issue.key}?${extra}`)) remove.mutate();
          }}
        >
          Delete issue
        </button>
      </div>
    </div>
  );
}

function Description({ issue, onSave }: { issue: Issue; onSave: (d: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(issue.description);
  return (
    <section>
      <div className="mb-1 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Description</h3>
        {!editing && (
          <button
            className="text-xs text-indigo-600 hover:underline"
            onClick={() => {
              setDraft(issue.description);
              setEditing(true);
            }}
          >
            Edit
          </button>
        )}
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <textarea
            aria-label="Description"
            className="input min-h-32 font-mono"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              className="btn-primary"
              onClick={() => {
                onSave(draft);
                setEditing(false);
              }}
            >
              Save
            </button>
            <button className="btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div onDoubleClick={() => setEditing(true)}>
          <Markdown source={issue.description} empty="No description. Double-click to add one." />
        </div>
      )}
    </section>
  );
}

function Children({ issue }: { issue: Issue }) {
  const isEpic = issue.type === 'epic';
  const canHaveChildren = issue.type !== 'subtask';
  const children =
    useIssues(
      isEpic ? { parentId: issue.id } : { parentId: issue.id, types: ['subtask'] },
      canHaveChildren,
    ).data ?? [];
  const create = useCreateIssue();
  const [title, setTitle] = useState('');
  if (!canHaveChildren) return null;
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">{isEpic ? 'Issues in this epic' : 'Subtasks'}</h3>
      <div className="rounded border border-slate-200 dark:border-slate-800">
        {children.map((c) => (
          <IssueRow key={c.id} issue={c} />
        ))}
        <form
          className="flex gap-1 p-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            create.mutate(
              {
                projectId: issue.projectId,
                title: title.trim(),
                type: isEpic ? 'task' : 'subtask',
                parentId: issue.id,
              },
              { onSuccess: () => setTitle('') },
            );
          }}
        >
          <TypeIcon type={isEpic ? 'task' : 'subtask'} />
          <input
            aria-label={isEpic ? 'Add issue to epic' : 'Add subtask'}
            className="input flex-1"
            placeholder={isEpic ? 'Add an issue…' : 'Add a subtask…'}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </form>
      </div>
    </section>
  );
}

function Comments({ issueId }: { issueId: number }) {
  const qc = useQueryClient();
  const { data: comments = [] } = useQuery({
    queryKey: keys.comments(issueId),
    queryFn: () => api.issues.comments(issueId),
  });
  const [body, setBody] = useState('');
  const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
  const done = () => invalidateIssues(qc);
  const add = useMutation({
    mutationFn: () => api.issues.addComment(issueId, body),
    onSuccess: () => {
      setBody('');
      done();
    },
    onError: toastError,
  });
  const edit = useMutation({
    mutationFn: (c: { id: number; body: string }) => api.comments.update(c.id, c.body),
    onSuccess: () => {
      setEditing(null);
      done();
    },
    onError: toastError,
  });
  const del = useMutation({
    mutationFn: (id: number) => api.comments.remove(id),
    onSuccess: done,
    onError: toastError,
  });
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">Comments</h3>
      <div className="flex flex-col gap-2">
        {comments.map((c) => (
          <div key={c.id} className="rounded border border-slate-200 p-2 dark:border-slate-800">
            <div className="mb-1 flex justify-between text-xs text-slate-500">
              <span>
                {new Date(c.createdAt).toLocaleString()}
                {c.updatedAt !== c.createdAt ? ' (edited)' : ''}
              </span>
              <span className="flex gap-2">
                <button
                  className="hover:underline"
                  onClick={() => setEditing({ id: c.id, body: c.body })}
                >
                  Edit
                </button>
                <button
                  className="hover:underline"
                  onClick={() => confirm('Delete comment?') && del.mutate(c.id)}
                >
                  Delete
                </button>
              </span>
            </div>
            {editing?.id === c.id ? (
              <div className="flex flex-col gap-1">
                <textarea
                  aria-label="Edit comment"
                  className="input min-h-20"
                  value={editing.body}
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                />
                <div className="flex gap-1">
                  <button
                    className="btn-primary"
                    disabled={!editing.body.trim()}
                    onClick={() => edit.mutate(editing)}
                  >
                    Save
                  </button>
                  <button className="btn" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <Markdown source={c.body} />
            )}
          </div>
        ))}
        <textarea
          aria-label="New comment"
          className="input min-h-16"
          placeholder="Add a comment… (markdown)"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <div>
          <button
            className="btn-primary"
            disabled={!body.trim() || add.isPending}
            onClick={() => add.mutate()}
          >
            Comment
          </button>
        </div>
      </div>
    </section>
  );
}

const FIELD_LABEL: Record<string, string> = { dueDate: 'due date', plannedDate: 'planned date' };

function ActivityList({ issueId }: { issueId: number }) {
  const { data = [] } = useQuery({
    queryKey: keys.activity(issueId),
    queryFn: () => api.issues.activity(issueId),
  });
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">Activity</h3>
      <ol className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
        {[...data].reverse().map((a) => {
          const field = a.field ? (FIELD_LABEL[a.field] ?? a.field) : '';
          let text: string;
          switch (a.kind) {
            case 'created':
              text = 'Created the issue';
              break;
            case 'commented':
              text = `Commented: “${a.toValue ?? ''}”`;
              break;
            case 'comment_edited':
              text = 'Edited a comment';
              break;
            case 'comment_deleted':
              text = 'Deleted a comment';
              break;
            default:
              text =
                field === 'description'
                  ? 'Updated the description'
                  : `${a.kind === 'moved' ? 'Moved' : 'Changed'} ${field}: ${a.fromValue ?? '—'} → ${a.toValue ?? '—'}`;
          }
          return (
            <li key={a.id} className="flex gap-2">
              <time className="shrink-0 text-slate-400">
                {new Date(a.createdAt).toLocaleString()}
              </time>
              <ActorBadge actor={a.actor} />
              <span>{text}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Who made a change (ADR-009): "user" → You, "claude" → Claude, else the raw name. */
export function actorLabel(actor: string): string {
  if (actor === 'user') return 'You';
  if (actor === 'claude') return 'Claude';
  return actor;
}

function ActorBadge({ actor }: { actor: string }) {
  const isClaude = actor === 'claude';
  return (
    <span
      className={`shrink-0 rounded px-1 text-[10px] font-semibold uppercase ${
        isClaude
          ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300'
          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      }`}
    >
      {actorLabel(actor)}
    </span>
  );
}
