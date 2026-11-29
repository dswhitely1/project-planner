# Daily Planner (Jira-style) — Design Spec

**Date:** 2026-11-28
**Feature slug:** `daily-planner`
**Status:** Approved in brainstorming — pending final spec review

## 1. Purpose

A personal, Jira-style project tracker used as the owner's daily project planner. One user, running locally on their Mac. It combines Jira's structure (projects, keyed issues, boards, sprints, epics) with a daily-planning lens (a **Today** view driven by a "planned date").

### Success criteria
- The user can plan each week (sprint) and each day (Today view) across all projects from one tool.
- Capturing a new issue takes under 5 seconds from anywhere (`c` shortcut or Today quick-add).
- Data survives restarts, upgrades, and `git clean`; it lives in a single SQLite file the user can back up.
- `npm run check` passes (typecheck, lint, format, unit, integration, e2e).

### Decisions from brainstorming
| Question | Decision |
|---|---|
| Users | Single user only |
| Runtime | Local web app on localhost, SQLite file |
| Stack | TypeScript full-stack: React + Vite + TanStack, Hono API, Drizzle + SQLite |
| Statuses | Per-project editable columns, each mapped to a category |
| Delivery | All features in one spec (built in dependency order) |

### In scope
Projects; issues (types, priority, labels, due date, planned date, estimate); per-project statuses; Kanban board with drag-and-drop; Today view with quick-add; global sprints + backlog; epics + subtasks; comments + activity log; full-text search + saved filters; keyboard shortcuts.

### Out of scope
Auth and multi-user, notifications or email, attachments, time tracking, reports and burndown charts, mobile layout, Jira import.

## 2. Architecture

```
jira-clone/                 npm workspaces, TypeScript strict
├── shared/                 Zod schemas + inferred types (API contracts)
├── server/                 Hono on Node, bound to 127.0.0.1:4317
│   ├── db/                 Drizzle schema, migrations, better-sqlite3 connection (WAL)
│   ├── modules/<domain>/   routes.ts → service.ts → repo.ts
│   │                       projects, statuses, issues, sprints, labels, comments,
│   │                       activity, search, filters, today
│   └── app.ts              mounts /api/*, serves built web/ as static with SPA fallback
└── web/                    React 19 + Vite + TanStack Router + TanStack Query
    ├── features/<domain>/  pages + components (today, board, backlog, issue, search, settings)
    ├── ui/                 shared primitives (Radix + Tailwind)
    └── lib/                typed API client, hotkeys, dnd-kit helpers
```

**Boundaries**
- `shared/` depends on nothing internal; both `server/` and `web/` import it.
- Server layering: routes parse and validate (Zod) → services own business rules → repos are the only code that touches Drizzle.
- Every mutating service call writes its `activity` row(s) in the **same SQLite transaction** as the change.

**Runtime**
- `npm run dev`: Vite dev server (HMR) with `/api` proxied to the Hono server.
- `npm start`: a single Node process serving the built SPA and the API.
- Data directory `~/.jira-clone/` (override with `PLANNER_DATA_DIR`) holds `planner.db`, `backups/`, and `logs/`.
- Listens on `127.0.0.1` only; no authentication.
- On startup: if migrations are pending, copy `planner.db` to `backups/planner-<timestamp>.db`, then migrate. The 5 most recent backups are kept.

## 3. Data Model

| Table | Columns | Constraints / notes |
|---|---|---|
| `projects` | id, key, name, color, next_issue_seq, archived_at, created_at, updated_at | `key` unique, `^[A-Z]{2,10}$`, immutable after creation |
| `statuses` | id, project_id, name, category, position | `category ∈ {todo, in_progress, done}`; new project gets To Do / In Progress / Done |
| `issues` | id, project_id, seq, key, type, title, description, status_id, priority, parent_id, sprint_id, due_date, planned_date, estimate, rank, completed_at, created_at, updated_at | unique (project_id, seq); unique key; `type ∈ {epic, story, task, bug, subtask}`; `priority ∈ {highest, high, medium, low, lowest}` default `medium`; `rank` fractional-index string |
| `labels` | id, name, color | `name` unique (case-insensitive); global |
| `issue_labels` | issue_id, label_id | PK (issue_id, label_id) |
| `sprints` | id, name, goal, start_date, end_date, state, created_at | `state ∈ {planned, active, closed}`; global (cross-project); at most one `active` |
| `comments` | id, issue_id, body, created_at, updated_at | markdown body |
| `activity` | id, issue_id, kind, field, from_value, to_value, created_at | `kind ∈ {created, field_changed, commented, comment_edited, comment_deleted, moved}` |
| `saved_filters` | id, name, criteria (JSON), position | criteria validated by a shared Zod schema |
| `issues_fts` | FTS5 over key, title, description, comment text | kept in sync by triggers |

Indexes: `issues(project_id, status_id, rank)`, `issues(sprint_id, rank)`, `issues(planned_date)`, `issues(due_date)`, `issues(parent_id)`, `activity(issue_id, created_at)`, `comments(issue_id, created_at)`.

### Business rules (enforced in services, covered by tests)
1. **Issue key:** on create, atomically read and increment `projects.next_issue_seq` inside the insert transaction; `key = <PROJECT_KEY>-<seq>`. Keys are never reused.
2. **Hierarchy:**
   - An `epic` has no parent.
   - A `story`, `task`, or `bug` may have a parent only if it is an `epic` in the same project.
   - A `subtask` must have a parent of type story, task, or bug in the same project.
   - Changing an issue's type is rejected (409) if the result breaks these rules for the issue or its children.
3. **Subtasks and sprints:** a subtask's `sprint_id` always equals its parent's. Moving a parent between sprints moves its subtasks; setting `sprint_id` directly on a subtask is rejected.
4. **Completion:** moving into a `done`-category status sets `completed_at = now`; moving out clears it.
5. **Statuses:**
   - A status cannot be deleted while issues use it (409); the UI offers to move those issues to another status first.
   - Each project must always have at least one status in each category.
6. **Sprints:**
   - Starting a sprint requires state `planned` and no other `active` sprint.
   - Closing requires state `active` and a choice for unfinished (non-done) issues: move them to a specified `planned` sprint, or to the backlog (`sprint_id = null`).
   - Closed sprints are read-only.
7. **Dates:** `due_date` and `planned_date` are local calendar dates stored as `YYYY-MM-DD` text with no timezone. Timestamps are UTC ISO-8601.
8. **Deletion:**
   - Projects are archived, never hard-deleted. Archived projects are hidden from navigation, boards, and Today, but still searchable when the filter opts in.
   - Deleting an issue requires confirmation and cascades to its subtasks, comments, labels, and activity.
   - Deleting an epic sets its children's `parent_id` to null; the children are not deleted.
9. **Ranking:** reordering sets `rank` between the neighbors' ranks using fractional indexing, so a move writes one row.

### Today view query
For a client-supplied local date `D`, return non-done issues in non-archived projects, grouped as:
1. **Overdue:** `due_date < D`.
2. **Planned today:** `planned_date = D`, plus `due_date = D`.
3. **In progress:** status category `in_progress` and in the active sprint.

Overdue takes precedence over Planned today, and Planned today over In progress, so each issue appears in exactly one group. Within a group, sort by priority, then rank.

## 4. UI

Layout: a left-side navigation (Today, active Sprint, Projects list, Saved filters, Search) and a main content area. Issue detail opens as a right-side panel over any view, with its own URL `/issue/:key`.

| Screen | Behavior |
|---|---|
| **Today** (`/today`, default route) | Overdue / Planned today / In progress sections. Quick-add input: issue created in the last-used project with `planned_date = today`. Per-row actions: mark done (moves to the project's first `done` status), push to tomorrow, open. |
| **Board** (`/p/:key/board`, `/sprint/board`) | One column per status (the sprint board groups by status category, since projects have different status columns). Drag across and within columns. Filter by type, priority, label, epic. Optional swimlanes by epic. Shows subtasks as cards with a parent indicator. |
| **Backlog** (`/backlog`) | Active sprint → planned sprints → backlog, with drag-and-drop between sections. Create, start, and close sprints; close dialog asks where unfinished work goes. Shows a points total per sprint. Filterable by project. |
| **Issue detail** | Inline-editable fields (title, type, status, priority, labels, parent, sprint, due date, planned date, estimate). Markdown description (edit/preview). Subtasks list (for non-epics) or child issues (for epics) with quick-add. Comments. Activity timeline. Delete with confirmation. |
| **Search / Filters** (`/search`) | Text query plus structured criteria: project, status category, type, priority, label, sprint (incl. backlog/active), due and planned date ranges, epic, include archived. Results list. Save as named filter; filters listed in nav and reorderable. |
| **Project settings** (`/p/:key/settings`) | Name and color; status editor (add, rename, reorder, set category, delete with reassign); archive or unarchive. |

### Keyboard shortcuts
| Key | Action |
|---|---|
| `c` | Create issue (modal) |
| `/` | Focus search |
| `g t` / `g b` / `g s` | Go to Today / current project's Board / Backlog |
| `j` / `k` | Move selection down / up in lists and boards |
| `Enter` | Open selected issue |
| `e` | Edit title of open or selected issue |
| `.` | Mark selected issue done |
| `Esc` | Close panel or modal |
| `?` | Show shortcut help |

Shortcuts are disabled while focus is in an input, textarea, or contenteditable element.

## 5. API

REST + JSON under `/api`. Request bodies and query strings are validated against Zod schemas from `shared/`.

| Method & path | Purpose |
|---|---|
| `GET/POST /projects`, `GET/PATCH /projects/:id`, `POST /projects/:id/archive`, `POST /projects/:id/unarchive` | Projects |
| `GET/POST /projects/:id/statuses`, `PATCH/DELETE /statuses/:id` (`?reassignTo=`), `POST /projects/:id/statuses/reorder` | Statuses |
| `GET /issues?<filter criteria>`, `POST /issues`, `GET /issues/:idOrKey`, `PATCH /issues/:id`, `DELETE /issues/:id` | Issues |
| `POST /issues/:id/move` `{ statusId?, sprintId?, beforeId?, afterId? }` | Board/backlog drag (status + sprint + rank, atomic) |
| `GET/POST /labels`, `PATCH/DELETE /labels/:id` | Labels |
| `GET/POST /sprints`, `PATCH /sprints/:id`, `POST /sprints/:id/start`, `POST /sprints/:id/close` `{ moveTo: sprintId \| null }` | Sprints |
| `GET/POST /issues/:id/comments`, `PATCH/DELETE /comments/:id` | Comments |
| `GET /issues/:id/activity` | Activity timeline |
| `GET /search?q=&<criteria>` | FTS + criteria |
| `GET/POST /filters`, `PATCH/DELETE /filters/:id`, `POST /filters/reorder` | Saved filters |
| `GET /today?date=YYYY-MM-DD` | Today view groups |

**Error envelope:** `{ "error": { "code": string, "message": string, "details"?: unknown } }`. Status codes: 400 validation, 404 not found, 409 rule or conflict violation, 500 unexpected.

**Client:** TanStack Query caches responses. Board and backlog moves are optimistic and roll back on error, with a toast. Mutations invalidate the related queries (issue lists, Today, the sprint).

## 6. Error Handling & Operations

- The server logs unexpected errors (with stack) to stderr and to `~/.jira-clone/logs/server.log`, rotated at 5 MB, 3 files kept.
- The process refuses to start with a clear message if the port is taken or the data directory isn't writable.
- SQLite runs in WAL mode with `foreign_keys = ON` and a `busy_timeout` of 5000 ms.
- Backups run before migrations (Section 2). `npm run backup` takes an on-demand copy using SQLite's online backup API.

## 7. Testing Strategy

- **Server (Vitest):** each test gets a fresh in-memory SQLite database with real migrations; no mocked DB. Covers every business rule in Section 3, the Today query (including month and year boundaries), FTS sync on issue and comment changes, and an activity row for every mutation.
- **API contract (Vitest + `app.request()`):** validation (400), not found (404), conflicts (409), and response shapes parsed with the shared Zod schemas.
- **Web (Vitest + Testing Library):** filter builder, hotkey handling (including suppression while typing), and optimistic move with rollback.
- **E2E (Playwright, against a temp data dir):**
  1. Create a project and an issue.
  2. Drag a card across columns.
  3. Plan, start, and close a sprint, moving unfinished issues.
  4. Quick-add on Today and mark it done.
  5. Search and save a filter.
- **Gate:** `npm run check` = `tsc -b` + ESLint + Prettier check + unit/integration + e2e. A GitHub Actions workflow runs the same.

## Amendment A1 (2026-11-28): Today carry-over (ADR-005)
Today adds a **Carried over** group: non-done issues with `planned_date < D` that aren't overdue. Precedence: Overdue > Carried over > Planned today > In progress. Sorted by planned date ascending, then priority, then rank. Per-row actions: Do today / Tomorrow. Section action: Move all to today.

## Amendment A2 (2026-11-28): Upcoming next 7 days (ADR-007)
Today adds an **Upcoming** group: non-done issues with due or planned date in (D, D+7], each placed on its earliest such date, grouped by day (only days with items). Precedence: Overdue > Carried over > Planned today > In progress > Upcoming. Within a day: due that day first, then priority, then rank. Row action: Do today.

