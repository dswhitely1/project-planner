import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router';
import { z } from 'zod';
import { Layout } from './components/Layout';
import { BacklogPage } from './features/backlog/BacklogPage';
import { ProjectBoardPage, SprintBoardPage } from './features/board/BoardPage';
import { SearchPage } from './features/search/SearchPage';
import { ProjectSettingsPage } from './features/settings/ProjectSettingsPage';
import { TodayPage } from './features/today/TodayPage';

const rootSearch = z.object({ issue: z.string().optional() });

const rootRoute = createRootRoute({
  component: Layout,
  validateSearch: (s) =>
    rootSearch.parse({ issue: typeof s.issue === 'string' ? s.issue : undefined }),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/today' });
  },
});

export const todayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/today',
  component: TodayPage,
});
export const backlogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/backlog',
  component: BacklogPage,
});
export const sprintBoardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sprint',
  component: SprintBoardPage,
});
export const projectBoardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/$key',
  component: ProjectBoardPage,
});
export const projectSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/$key/settings',
  component: ProjectSettingsPage,
});

const searchSchema = z.object({
  q: z.string().optional(),
  filter: z.coerce.number().int().positive().optional(),
});
export const searchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/search',
  validateSearch: (s) => {
    const r = searchSchema.safeParse(s);
    return r.success ? r.data : {};
  },
  component: SearchPage,
});

const issueRedirectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/issue/$key',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/today', search: { issue: params.key.toUpperCase() } });
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  todayRoute,
  backlogRoute,
  sprintBoardRoute,
  projectBoardRoute,
  projectSettingsRoute,
  searchRoute,
  issueRedirectRoute,
]);

export const router = createRouter({ routeTree, defaultPreload: false });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
