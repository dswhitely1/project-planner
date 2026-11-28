import type { Issue } from '@planner/shared';
import type { ReactNode } from 'react';
import { useIssuePanel } from '../features/issue/panel-state';
import { useLabels, useStatuses } from '../lib/queries';
import { useIsSelected } from '../lib/selection';
import { LabelChip, PriorityIcon, StatusPill, TypeIcon } from './badges';

export function IssueRow({
  issue,
  actions,
  meta,
}: {
  issue: Issue;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  const { open } = useIssuePanel();
  const selected = useIsSelected(issue.id);
  const { byId } = useStatuses();
  const labels = useLabels().data ?? [];
  const status = byId.get(issue.statusId);
  return (
    <div
      data-issue-id={issue.id}
      className={`group flex items-center gap-2 border-b border-slate-100 px-2 py-1.5 text-sm dark:border-slate-800 ${
        selected
          ? 'bg-indigo-50 ring-1 ring-indigo-400 ring-inset dark:bg-indigo-950'
          : 'hover:bg-slate-50 dark:hover:bg-slate-900'
      }`}
    >
      {actions}
      <TypeIcon type={issue.type} />
      <button
        type="button"
        onClick={() => open(issue.key)}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <span className="shrink-0 font-mono text-xs text-slate-500">{issue.key}</span>
        <span
          className={`truncate ${status?.category === 'done' ? 'text-slate-400 line-through' : ''}`}
        >
          {issue.title}
        </span>
      </button>
      {issue.labelIds.map((id) => {
        const l = labels.find((x) => x.id === id);
        return l ? <LabelChip key={id} name={l.name} color={l.color} /> : null;
      })}
      {meta}
      {issue.estimate !== null && (
        <span className="rounded-full bg-slate-100 px-1.5 text-xs dark:bg-slate-800">
          {issue.estimate}
        </span>
      )}
      <PriorityIcon priority={issue.priority} />
      {status && <StatusPill name={status.name} category={status.category} />}
    </div>
  );
}
