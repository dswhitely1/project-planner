import {
  ISSUE_TYPES,
  PRIORITIES,
  type Issue,
  type IssueType,
  type Priority,
} from '@planner/shared';
import { useLabels } from '../../lib/queries';

export interface BoardFilterState {
  type: IssueType | '';
  priority: Priority | '';
  labelId: number | '';
  epicId: number | '' | 'none';
  text: string;
}
export const EMPTY_FILTERS: BoardFilterState = {
  type: '',
  priority: '',
  labelId: '',
  epicId: '',
  text: '',
};

/** Resolves the epic an issue belongs to (directly, or via its parent for subtasks). */
export function epicOf(issue: Issue, byId: Map<number, Issue>): number | null {
  const parent = issue.parentId ? byId.get(issue.parentId) : undefined;
  if (!parent) return null;
  if (parent.type === 'epic') return parent.id;
  const grand = parent.parentId ? byId.get(parent.parentId) : undefined;
  return grand?.type === 'epic' ? grand.id : null;
}

export function applyBoardFilters(
  issues: Issue[],
  f: BoardFilterState,
  byId: Map<number, Issue>,
): Issue[] {
  const text = f.text.trim().toLowerCase();
  return issues.filter(
    (i) =>
      (!f.type || i.type === f.type) &&
      (!f.priority || i.priority === f.priority) &&
      (!f.labelId || i.labelIds.includes(f.labelId)) &&
      (f.epicId === '' ||
        (f.epicId === 'none' ? epicOf(i, byId) === null : epicOf(i, byId) === f.epicId)) &&
      (!text || i.title.toLowerCase().includes(text) || i.key.toLowerCase().includes(text)),
  );
}

export function BoardFilters({
  value,
  onChange,
  epics,
  extra,
}: {
  value: BoardFilterState;
  onChange: (v: BoardFilterState) => void;
  epics: Issue[];
  extra?: React.ReactNode;
}) {
  const labels = useLabels().data ?? [];
  const set = (patch: Partial<BoardFilterState>) => onChange({ ...value, ...patch });
  const active = JSON.stringify(value) !== JSON.stringify(EMPTY_FILTERS);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <input
        aria-label="Filter board"
        className="input w-48"
        placeholder="Filter…"
        value={value.text}
        onChange={(e) => set({ text: e.target.value })}
      />
      <select
        aria-label="Type filter"
        className="input"
        value={value.type}
        onChange={(e) => set({ type: e.target.value as IssueType | '' })}
      >
        <option value="">All types</option>
        {ISSUE_TYPES.filter((t) => t !== 'epic').map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <select
        aria-label="Priority filter"
        className="input"
        value={value.priority}
        onChange={(e) => set({ priority: e.target.value as Priority | '' })}
      >
        <option value="">All priorities</option>
        {PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
      <select
        aria-label="Label filter"
        className="input"
        value={value.labelId}
        onChange={(e) => set({ labelId: e.target.value ? Number(e.target.value) : '' })}
      >
        <option value="">All labels</option>
        {labels.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      {epics.length > 0 && (
        <select
          aria-label="Epic filter"
          className="input"
          value={value.epicId}
          onChange={(e) =>
            set({
              epicId:
                e.target.value === ''
                  ? ''
                  : e.target.value === 'none'
                    ? 'none'
                    : Number(e.target.value),
            })
          }
        >
          <option value="">All epics</option>
          <option value="none">No epic</option>
          {epics.map((ep) => (
            <option key={ep.id} value={ep.id}>
              {ep.key} {ep.title}
            </option>
          ))}
        </select>
      )}
      {active && (
        <button
          className="text-xs text-indigo-600 hover:underline"
          onClick={() => onChange(EMPTY_FILTERS)}
        >
          Clear
        </button>
      )}
      {extra}
    </div>
  );
}
