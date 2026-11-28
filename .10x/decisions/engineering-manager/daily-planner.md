# Engineering Manager — daily-planner

**Date:** 2026-11-28
Each task is ≤ half a day. Order = dependency order. Each task ends green (`typecheck` + tests) and is committed.

| # | Task | Depends | Est |
|---|---|---|---|
| T1 | Workspace scaffold: root package.json (workspaces), tsconfig base, ESLint/Prettier, Vitest config, `.gitignore`, scripts | – | 2h |
| T2 | `shared/`: Zod schemas (entities, inputs, criteria, error envelope, zLocalDate) | T1 | 3h |
| T3 | `server/db`: Drizzle schema, generated migration + FTS5 migration, connection/pragmas, migrate + backup, `createTestDb` | T2 | 4h |
| T4 | Server core: AppError + onError, Hono app, host guard, logger, static serving, entrypoint | T3 | 2h |
| T5 | Projects + statuses modules (rules 5, defaults, archive) + tests | T4 | 4h |
| T6 | Activity module (`recordChanges`, timeline) + labels module + tests | T4 | 3h |
| T7 | Issues module: create (key seq), update, delete cascades, hierarchy rules, completion, labels attach + tests | T5,T6 | 4h |
| T8 | Issue move (status + sprint + rank) + list with criteria + tests | T7 | 3h |
| T9 | Sprints module (lifecycle, close moveTo, subtasks follow parent) + tests | T8 | 3h |
| T10 | Comments, search (FTS + criteria), saved filters, Today query + tests | T8 | 4h |
| T11 | `web/` scaffold: Vite, Tailwind, Router, Query, API client, app shell + nav | T2 | 3h |
| T12 | Issue panel (fields, description, subtasks/children, comments, activity) + create modal | T11,T10 | 4h |
| T13 | Today view with quick-add, done, push-to-tomorrow | T12 | 3h |
| T14 | Project board with dnd-kit + filters + epic swimlanes; sprint board | T12 | 4h |
| T15 | Backlog / sprint planning screen | T14 | 4h |
| T16 | Search/filters screen, project settings (status editor) | T12 | 4h |
| T17 | Keyboard shortcuts + help overlay | T13–T16 | 3h |
| T18 | Playwright e2e (5 journeys), `npm run check`, GitHub Actions | all | 4h |

**Total:** about 63h, roughly 8 focused days.

## Risks / unknowns
- dnd-kit multi-container sortable (board + backlog) is the trickiest UI work. Isolate it in a reusable `SortableLists` helper.
- Vite 8 / Vitest 5 / Tailwind 4 / Zod 4 are recent majors; check the APIs during T1/T11.
- FTS5 triggers with comments aggregation (T3): covered by tests.
