import {
  type Issue,
  ISSUE_TYPES,
  PRIORITIES,
  STATUS_CATEGORIES,
  type IssueCriteria,
  type Label,
  type Project,
  type Sprint,
} from '@planner/shared';
import { CATEGORY_LABEL } from '../../components/badges';

type ArrayKey = 'projectIds' | 'statusCategories' | 'types' | 'priorities' | 'labelIds';

/** Toggles `v` in criteria[key]; removes the key when the array becomes empty. */
export function toggleIn<K extends ArrayKey>(
  c: IssueCriteria,
  key: K,
  v: NonNullable<IssueCriteria[K]>[number],
): IssueCriteria {
  const cur = (c[key] ?? []) as (typeof v)[];
  const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
  const { [key]: _drop, ...rest } = c;
  return next.length ? { ...rest, [key]: next } : rest;
}

/** Sets or clears a scalar criterion. Empty string / undefined / false removes it. */
export function setScalar<K extends keyof IssueCriteria>(
  c: IssueCriteria,
  key: K,
  v: IssueCriteria[K] | '' | undefined,
): IssueCriteria {
  const { [key]: _drop, ...rest } = c;
  return v === '' || v === undefined || v === false ? rest : { ...rest, [key]: v };
}

function Chips<T extends string | number>({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: { value: T; label: string }[];
  selected: T[] | undefined;
  onToggle: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-wrap items-center gap-1">
      <legend className="sr-only">{label}</legend>
      <span className="w-20 text-xs font-semibold text-slate-500 uppercase">{label}</span>
      {options.map((o) => {
        const on = selected?.includes(o.value) ?? false;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(o.value)}
            className={`rounded-full border px-2 py-0.5 text-xs ${
              on
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </fieldset>
  );
}

export function FilterBuilder({
  value,
  onChange,
  projects,
  labels,
  sprints,
  epics = [],
}: {
  value: IssueCriteria;
  onChange: (c: IssueCriteria) => void;
  projects: Project[];
  labels: Label[];
  sprints: Sprint[];
  epics?: Issue[];
}) {
  const sprintValue = value.sprint === undefined ? '' : String(value.sprint);
  return (
    <div className="flex flex-col gap-2">
      <Chips
        label="Project"
        options={projects.map((p) => ({ value: p.id, label: p.key }))}
        selected={value.projectIds}
        onToggle={(v) => onChange(toggleIn(value, 'projectIds', v))}
      />
      <Chips
        label="Status"
        options={STATUS_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
        selected={value.statusCategories}
        onToggle={(v) => onChange(toggleIn(value, 'statusCategories', v))}
      />
      <Chips
        label="Type"
        options={ISSUE_TYPES.map((t) => ({ value: t, label: t }))}
        selected={value.types}
        onToggle={(v) => onChange(toggleIn(value, 'types', v))}
      />
      <Chips
        label="Priority"
        options={PRIORITIES.map((p) => ({ value: p, label: p }))}
        selected={value.priorities}
        onToggle={(v) => onChange(toggleIn(value, 'priorities', v))}
      />
      {labels.length > 0 && (
        <Chips
          label="Label"
          options={labels.map((l) => ({ value: l.id, label: l.name }))}
          selected={value.labelIds}
          onToggle={(v) => onChange(toggleIn(value, 'labelIds', v))}
        />
      )}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1">
          <span className="w-20 text-xs font-semibold text-slate-500 uppercase">Sprint</span>
          <select
            aria-label="Sprint"
            className="input"
            value={sprintValue}
            onChange={(e) => {
              const v = e.target.value;
              onChange(
                setScalar(
                  value,
                  'sprint',
                  v === '' ? '' : v === 'backlog' || v === 'active' ? v : Number(v),
                ),
              );
            }}
          >
            <option value="">Any</option>
            <option value="active">Active sprint</option>
            <option value="backlog">Backlog (no sprint)</option>
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1">
          <span className="text-xs font-semibold text-slate-500 uppercase">Epic</span>
          <select
            aria-label="Epic"
            className="input max-w-56"
            value={value.epicId ?? ''}
            onChange={(e) =>
              onChange(setScalar(value, 'epicId', e.target.value ? Number(e.target.value) : ''))
            }
          >
            <option value="">Any</option>
            {/* Keep a saved filter's epic visible even if it isn't in the list. */}
            {value.epicId !== undefined && !epics.some((ep) => ep.id === value.epicId) && (
              <option value={value.epicId}>Epic #{value.epicId}</option>
            )}
            {epics.map((ep) => (
              <option key={ep.id} value={ep.id}>
                {ep.key} {ep.title}
              </option>
            ))}
          </select>
        </label>
        <DateRange
          label="Due"
          from={value.dueFrom}
          to={value.dueTo}
          onChange={(f, t) => onChange(setScalar(setScalar(value, 'dueFrom', f), 'dueTo', t))}
        />
        <DateRange
          label="Planned"
          from={value.plannedFrom}
          to={value.plannedTo}
          onChange={(f, t) =>
            onChange(setScalar(setScalar(value, 'plannedFrom', f), 'plannedTo', t))
          }
        />
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={value.includeArchived ?? false}
            onChange={(e) => onChange(setScalar(value, 'includeArchived', e.target.checked))}
          />
          Include archived projects
        </label>
      </div>
    </div>
  );
}

function DateRange({
  label,
  from,
  to,
  onChange,
}: {
  label: string;
  from?: string;
  to?: string;
  onChange: (from: string, to: string) => void;
}) {
  return (
    <span className="flex items-center gap-1">
      <span className="text-xs font-semibold text-slate-500 uppercase">{label}</span>
      <input
        aria-label={`${label} from`}
        type="date"
        className="input"
        value={from ?? ''}
        onChange={(e) => onChange(e.target.value, to ?? '')}
      />
      –
      <input
        aria-label={`${label} to`}
        type="date"
        className="input"
        value={to ?? ''}
        onChange={(e) => onChange(from ?? '', e.target.value)}
      />
    </span>
  );
}
