import type { Issue } from '@planner/shared';
import { useIssuePanel } from '../features/issue/panel-state';
import { useLabels, useProjects } from '../lib/queries';
import { useIsSelected } from '../lib/selection';
import { LabelChip, PriorityIcon, TypeIcon } from './badges';

export function IssueCard({
  issue,
  parentKey,
  showProject,
  dragging,
}: {
  issue: Issue;
  parentKey?: string;
  showProject?: boolean;
  dragging?: boolean;
}) {
  const { open } = useIssuePanel();
  const selected = useIsSelected(issue.id);
  const labels = useLabels().data ?? [];
  const project = (useProjects().data ?? []).find((p) => p.id === issue.projectId);
  return (
    <div
      data-issue-id={issue.id}
      role="button"
      tabIndex={-1}
      onClick={() => open(issue.key)}
      className={`cursor-grab rounded-md border bg-white p-2 text-sm shadow-sm active:cursor-grabbing dark:bg-slate-800 ${
        selected
          ? 'border-indigo-500 ring-1 ring-indigo-500'
          : 'border-slate-200 dark:border-slate-700'
      } ${dragging ? 'rotate-1 shadow-lg' : ''}`}
    >
      <p className="mb-2 line-clamp-3">{issue.title}</p>
      {issue.labelIds.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {issue.labelIds.map((id) => {
            const l = labels.find((x) => x.id === id);
            return l ? <LabelChip key={id} name={l.name} color={l.color} /> : null;
          })}
        </div>
      )}
      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <TypeIcon type={issue.type} />
        {showProject && project && (
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: project.color }}
            title={project.name}
          />
        )}
        <span className="font-mono">{issue.key}</span>
        {parentKey && <span title="Parent">↑ {parentKey}</span>}
        <span className="flex-1" />
        {issue.dueDate && <span title="Due">📅 {issue.dueDate.slice(5)}</span>}
        {issue.estimate !== null && (
          <span className="rounded-full bg-slate-100 px-1.5 dark:bg-slate-700">
            {issue.estimate}
          </span>
        )}
        <PriorityIcon priority={issue.priority} />
      </div>
    </div>
  );
}
