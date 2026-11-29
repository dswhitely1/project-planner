import { IssueCriteriaSchema, type IssueCriteria, type SavedFilter } from '@planner/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { IssueRow } from '../../components/IssueRow';
import { useConfirm, usePrompt } from '../../components/dialogs';
import { api } from '../../lib/api';
import { keys, useFilters, useIssues, useLabels, useProjects, useSprints } from '../../lib/queries';
import { useSelectableIssues } from '../../lib/selection';
import { toast, toastError } from '../../lib/toast';
import { FilterBuilder } from './FilterBuilder';

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function SearchPage() {
  const { q = '', filter: filterId } = useSearch({ strict: false }) as {
    q?: string;
    filter?: number;
  };
  const filters = useFilters().data;
  const saved = filters?.find((f) => f.id === filterId);
  if (filterId && !filters) return null;
  // Remount when the selected filter changes so its criteria become the initial state.
  return (
    <SearchView
      key={saved ? `f${saved.id}` : 'adhoc'}
      initialText={saved ? (saved.criteria.text ?? '') : q}
      saved={saved}
      filters={filters}
    />
  );
}

function SearchView({
  initialText,
  saved,
  filters,
}: {
  initialText: string;
  saved: SavedFilter | undefined;
  filters: SavedFilter[] | undefined;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const prompt = usePrompt();
  const projects = useProjects(true).data ?? [];
  const labels = useLabels().data ?? [];
  const sprints = useSprints().data ?? [];
  const epics = useIssues({ types: ['epic'], includeArchived: true }).data ?? [];
  const [text, setText] = useState(initialText);
  const [criteria, setCriteria] = useState<IssueCriteria>(() => {
    if (!saved) return {};
    const { text: _text, ...rest } = saved.criteria;
    return rest;
  });

  const dText = useDebounced(text, 200);
  const dCriteria = useDebounced(criteria, 100);
  const { data: results = [], isFetching } = useQuery({
    queryKey: keys.search(dText, dCriteria),
    queryFn: () => api.search(dText, dCriteria),
    placeholderData: keepPreviousData,
  });
  useSelectableIssues(results);

  const full: IssueCriteria = IssueCriteriaSchema.parse(
    text.trim() ? { ...criteria, text: text.trim() } : criteria,
  );
  const dirty = saved && JSON.stringify(saved.criteria) !== JSON.stringify(full);

  const refresh = () => void qc.invalidateQueries({ queryKey: keys.filters });
  const create = useMutation({
    mutationFn: (name: string) => api.filters.create({ name, criteria: full }),
    onSuccess: (f) => {
      refresh();
      toast(`Saved filter “${f.name}”`);
      void navigate({ to: '/search', search: { filter: f.id } });
    },
    onError: toastError,
  });
  const update = useMutation({
    mutationFn: () => api.filters.update(saved!.id, { criteria: full }),
    onSuccess: () => {
      refresh();
      toast('Filter updated');
    },
    onError: toastError,
  });
  const rename = useMutation({
    mutationFn: (name: string) => api.filters.update(saved!.id, { name }),
    onSuccess: refresh,
    onError: toastError,
  });
  const remove = useMutation({
    mutationFn: () => api.filters.remove(saved!.id),
    onSuccess: () => {
      refresh();
      void navigate({ to: '/search', search: {} });
    },
    onError: toastError,
  });
  const reorder = useMutation({
    mutationFn: api.filters.reorder,
    onSuccess: refresh,
    onError: toastError,
  });
  const moveSaved = (delta: -1 | 1) => {
    if (!filters || !saved) return;
    const ids = filters.map((f) => f.id);
    const i = ids.indexOf(saved.id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    reorder.mutate(ids);
  };

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold">{saved ? saved.name : 'Search'}</h1>
        {saved && (
          <>
            <button
              className="text-xs text-indigo-600 hover:underline"
              onClick={() =>
                void prompt({
                  title: 'Rename filter',
                  label: 'Name',
                  initialValue: saved.name,
                }).then((n) => n && rename.mutate(n))
              }
            >
              Rename
            </button>
            <button
              className="text-xs text-slate-500 hover:underline"
              aria-label="Move filter up"
              onClick={() => moveSaved(-1)}
            >
              ↑
            </button>
            <button
              className="text-xs text-slate-500 hover:underline"
              aria-label="Move filter down"
              onClick={() => moveSaved(1)}
            >
              ↓
            </button>
            <button
              className="text-xs text-red-600 hover:underline"
              onClick={() =>
                void confirm({
                  title: `Delete filter “${saved.name}”?`,
                  confirmLabel: 'Delete',
                  danger: true,
                }).then((ok) => ok && remove.mutate())
              }
            >
              Delete
            </button>
          </>
        )}
        <span className="flex-1" />
        {dirty && (
          <button className="btn" onClick={() => update.mutate()}>
            Save changes
          </button>
        )}
        <button
          className="btn-primary"
          onClick={() =>
            void prompt({ title: 'Name this filter', label: 'Name' }).then(
              (name) => name && create.mutate(name),
            )
          }
        >
          Save as filter
        </button>
      </div>
      <input
        data-search-input
        aria-label="Search text"
        className="input mb-3 w-full py-2 text-base"
        placeholder="Search titles, descriptions, comments, keys…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="mb-4 rounded-md border border-slate-200 p-3 dark:border-slate-800">
        <FilterBuilder
          value={criteria}
          onChange={setCriteria}
          projects={projects}
          labels={labels}
          sprints={sprints}
          epics={epics}
        />
      </div>
      <p className="mb-1 text-xs text-slate-500">
        {results.length} result{results.length === 1 ? '' : 's'}
        {isFetching ? ' …' : ''}
      </p>
      <div className="rounded-md border border-slate-200 dark:border-slate-800">
        {results.map((i) => (
          <IssueRow key={i.id} issue={i} />
        ))}
        {results.length === 0 && <p className="p-3 text-sm text-slate-400">No matching issues.</p>}
      </div>
    </div>
  );
}
