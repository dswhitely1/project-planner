# Principal Architect — daily-planner

**Date:** 2026-11-28
**ADRs:** 001 (architecture), 002 (data layer), 003 (ranking), 004 (activity log)

## Components
| Unit | Responsibility | Depends on |
|---|---|---|
| `shared/schemas/*` | Zod schemas for entities, inputs, filter criteria, error envelope | zod |
| `server/db` | connection, pragmas, Drizzle schema, migrations, backup | better-sqlite3, drizzle |
| `server/modules/projects` | CRUD, archive, key validation, default statuses | db, statuses |
| `server/modules/statuses` | CRUD, reorder, category invariants, delete-with-reassign | db |
| `server/modules/issues` | CRUD, key generation, hierarchy rules, move (status + sprint + rank), completion | db, activity, ranking |
| `server/modules/sprints` | lifecycle (planned → active → closed), close with moveTo | db, issues, activity |
| `server/modules/labels` | global labels, attach/detach | db |
| `server/modules/comments` | CRUD + activity | db, activity |
| `server/modules/activity` | `recordChanges` helper, timeline query | db |
| `server/modules/search` | FTS5 query + criteria filter (shared criteria → SQL) | db |
| `server/modules/filters` | saved filter CRUD/reorder | db |
| `server/modules/today` | grouped Today query | db |
| `server/lib/errors` | `AppError(code, status)`, error middleware → envelope | hono |
| `web/lib/api` | typed fetch client, error parsing | shared |
| `web/features/*` | today, board, backlog, issue panel, search, settings, shortcuts | api, query |

## Data flow
UI → TanStack Query mutation → `fetch /api` → route (Zod parse) → service (`db.transaction`: rules + repo writes + activity) → JSON → cache invalidation or optimistic reconcile.

## Key trade-offs
- Synchronous SQLite driver: simplicity over concurrency (single user).
- Global sprints over per-project sprints, because sprints model the user's week. The sprint board groups by status category.
- Issue filtering has one shared criteria schema used by `/issues`, `/search`, and saved filters, so the three can't disagree.

## Failure modes
| Failure | Handling |
|---|---|
| Rule violation (hierarchy, status in use, sprint state) | 409 with code; UI toast; optimistic rollback |
| Invalid input | 400 with Zod issues in `details` |
| Migration failure | Backup taken first; process exits non-zero with message |
| Port in use / data dir unwritable | Clear startup error, exit 1 |
| Unexpected exception | 500 envelope; stack logged to stderr and the log file |
