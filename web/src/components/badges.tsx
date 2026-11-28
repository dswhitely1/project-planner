import type { IssueType, Priority, StatusCategory } from '@planner/shared';

const TYPE_STYLE: Record<IssueType, { label: string; cls: string; glyph: string }> = {
  epic: { label: 'Epic', cls: 'bg-purple-600', glyph: '⚡' },
  story: { label: 'Story', cls: 'bg-green-600', glyph: '▲' },
  task: { label: 'Task', cls: 'bg-sky-600', glyph: '✓' },
  bug: { label: 'Bug', cls: 'bg-red-600', glyph: '●' },
  subtask: { label: 'Subtask', cls: 'bg-slate-500', glyph: '↳' },
};

export function TypeIcon({ type }: { type: IssueType }) {
  const s = TYPE_STYLE[type];
  return (
    <span
      title={s.label}
      aria-label={s.label}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-[9px] text-white ${s.cls}`}
    >
      {s.glyph}
    </span>
  );
}

const PRIORITY_STYLE: Record<Priority, { cls: string; glyph: string }> = {
  highest: { cls: 'text-red-600', glyph: '⇈' },
  high: { cls: 'text-orange-500', glyph: '↑' },
  medium: { cls: 'text-amber-500', glyph: '=' },
  low: { cls: 'text-sky-500', glyph: '↓' },
  lowest: { cls: 'text-slate-400', glyph: '⇊' },
};

export function PriorityIcon({ priority }: { priority: Priority }) {
  const s = PRIORITY_STYLE[priority];
  return (
    <span
      title={`Priority: ${priority}`}
      aria-label={`Priority ${priority}`}
      className={`w-3 text-center text-sm font-bold ${s.cls}`}
    >
      {s.glyph}
    </span>
  );
}

export const CATEGORY_LABEL: Record<StatusCategory, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

const CATEGORY_CLS: Record<StatusCategory, string> = {
  todo: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  in_progress: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  done: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
};

export function StatusPill({ name, category }: { name: string; category: StatusCategory }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase ${CATEGORY_CLS[category]}`}
    >
      {name}
    </span>
  );
}

export function LabelChip({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="rounded-full px-1.5 py-0.5 text-[11px] font-medium text-white"
      style={{ backgroundColor: color }}
    >
      {name}
    </span>
  );
}
