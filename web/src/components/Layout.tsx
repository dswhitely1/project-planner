import { Link, Outlet, useNavigate, useParams } from '@tanstack/react-router';
import { CreateIssueModal } from '../features/issue/CreateIssueModal';
import { IssuePanel } from '../features/issue/IssuePanel';
import { useIssuePanel } from '../features/issue/panel-state';
import { NewProjectDialog } from '../features/projects/NewProjectDialog';
import { isEditableTarget, useHotkeys } from '../lib/hotkeys';
import { useLiveUpdates } from '../lib/live';
import { lastProjectId } from '../lib/prefs';
import { useFilters, useMarkDone, useProjects } from '../lib/queries';
import { moveSelection, selectedIssue } from '../lib/selection';
import { createStore } from '../lib/store';
import { Toasts } from '../lib/toast';
import { ShortcutHelp } from './ShortcutHelp';

/** Global UI state reachable from hotkeys. */
export const ui = createStore({ creating: false, help: false, newProject: false });
export const focusPanelTitle = () =>
  document.querySelector<HTMLInputElement>('[data-panel-title]')?.focus();

const navCls =
  'block rounded px-2 py-1 text-sm hover:bg-slate-200 dark:hover:bg-slate-800 [&.active]:bg-indigo-100 [&.active]:font-semibold [&.active]:text-indigo-800 dark:[&.active]:bg-indigo-950 dark:[&.active]:text-indigo-200';

export function Layout() {
  useLiveUpdates();
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { key?: string };
  const projects = useProjects().data ?? [];
  const filters = useFilters().data ?? [];
  const panel = useIssuePanel();
  const state = ui.use((s) => s);
  const markDone = useMarkDone();

  const currentProjectKey =
    params.key ?? projects.find((p) => p.id === lastProjectId.get())?.key ?? projects[0]?.key;

  useHotkeys({
    c: () => ui.set((s) => ({ ...s, creating: true })),
    '/': () =>
      void navigate({ to: '/search' }).then(() =>
        document.querySelector<HTMLInputElement>('[data-search-input]')?.focus(),
      ),
    '?': () => ui.set((s) => ({ ...s, help: !s.help })),
    'g t': () => void navigate({ to: '/today' }),
    'g b': () =>
      currentProjectKey
        ? void navigate({ to: '/p/$key', params: { key: currentProjectKey } })
        : undefined,
    'g s': () => void navigate({ to: '/backlog' }),
    j: () => moveSelection(1),
    k: () => moveSelection(-1),
    Enter: () => {
      const i = selectedIssue();
      if (i) panel.open(i.key);
    },
    e: () => {
      const i = selectedIssue();
      if (i && panel.openKey !== i.key) {
        panel.open(i.key);
        setTimeout(focusPanelTitle, 100);
      } else focusPanelTitle();
    },
    '.': () => {
      const i = selectedIssue();
      if (i) markDone(i);
    },
    Escape: (e) => {
      // In a text field, Escape just leaves the field.
      if (isEditableTarget(e.target)) (e.target as HTMLElement).blur();
      else if (state.help) ui.set((s) => ({ ...s, help: false }));
      else if (panel.openKey) panel.close();
    },
  });

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="flex w-56 shrink-0 flex-col gap-4 overflow-y-auto border-r border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <span className="font-bold tracking-tight">Planner</span>
          <button
            className="btn-primary"
            onClick={() => ui.set((s) => ({ ...s, creating: true }))}
            title="Create issue (c)"
          >
            + Create
          </button>
        </div>
        <nav className="flex flex-col gap-0.5">
          <Link to="/today" className={navCls}>
            Today
          </Link>
          <Link to="/sprint" className={navCls}>
            Sprint board
          </Link>
          <Link to="/backlog" className={navCls}>
            Backlog
          </Link>
          <Link to="/search" className={navCls}>
            Search
          </Link>
        </nav>
        <div>
          <div className="mb-1 flex items-center justify-between px-2 text-xs font-semibold text-slate-500 uppercase">
            Projects
            <button
              aria-label="New project"
              title="New project"
              className="text-base leading-none hover:text-slate-900 dark:hover:text-white"
              onClick={() => ui.set((s) => ({ ...s, newProject: true }))}
            >
              +
            </button>
          </div>
          <nav className="flex flex-col gap-0.5">
            {projects.map((p) => (
              <Link key={p.id} to="/p/$key" params={{ key: p.key }} className={navCls}>
                <span
                  className="mr-1.5 inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
                {p.name}
              </Link>
            ))}
            {projects.length === 0 && (
              <p className="px-2 text-xs text-slate-400">No projects yet.</p>
            )}
          </nav>
        </div>
        {filters.length > 0 && (
          <div>
            <div className="mb-1 px-2 text-xs font-semibold text-slate-500 uppercase">Filters</div>
            <nav className="flex flex-col gap-0.5">
              {filters.map((f) => (
                <Link
                  key={f.id}
                  to="/search"
                  search={{ filter: f.id }}
                  className={navCls}
                  activeOptions={{ includeSearch: true }}
                >
                  {f.name}
                </Link>
              ))}
            </nav>
          </div>
        )}
        <button
          className="mt-auto text-left text-xs text-slate-400 hover:text-slate-600"
          onClick={() => ui.set((s) => ({ ...s, help: true }))}
        >
          Keyboard shortcuts <span className="kbd">?</span>
        </button>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
      {panel.openKey && <IssuePanel issueKey={panel.openKey} onClose={panel.close} />}
      <CreateIssueModal
        open={state.creating}
        onClose={() => ui.set((s) => ({ ...s, creating: false }))}
        defaultProjectKey={currentProjectKey}
      />
      <NewProjectDialog
        open={state.newProject}
        onClose={() => ui.set((s) => ({ ...s, newProject: false }))}
      />
      <ShortcutHelp open={state.help} onClose={() => ui.set((s) => ({ ...s, help: false }))} />
      <Toasts />
    </div>
  );
}
