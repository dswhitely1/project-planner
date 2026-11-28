# SDE — daily-planner

**Date:** 2026-11-28
**Status:** T1–T18 implemented; `npm run check` green (92 unit/integration + 6 e2e).

## What was built
- **shared/**: Zod schemas for every entity and input, the shared `IssueCriteriaSchema`, `zLocalDate`, and date helpers.
- **server/**:
  - Hono app with error envelope, localhost Host/Origin/content-type guards, and a rotating file logger.
  - Modules: projects, statuses, labels, issues, sprints, comments, activity, search, filters, today.
  - SQLite via Drizzle, with an FTS5 table and triggers, and pre-migration backups.
  - `npm run backup` CLI.
- **web/**:
  - App shell with sidebar, issue side panel (`?issue=KEY`), create modal, and new-project dialog.
  - Today page (quick-add, mark done, push to tomorrow).
  - Project board (filters, epic swimlanes, done-column window).
  - Cross-project sprint board (columns by category).
  - Backlog / sprint planning (create, edit, start, complete, delete sprints).
  - Search + filter builder + saved filters (rename, reorder, update, delete).
  - Project settings (status editor with delete-and-reassign, labels, archive).
  - Global shortcuts and help overlay.
- **e2e/**: 5 spec journeys plus a rollback-on-rejected-move test. GitHub Actions CI runs `npm run check`.

## Deviations from plan
| Planned | Actual | Why |
|---|---|---|
| routes → service → **repo** layering | Repos folded into services (services call Drizzle directly) | Queries are short and module-local; a separate repo layer added indirection without isolation benefit. Services still own all rules and transactions. |
| Radix primitives | Native `<dialog>`, `<select>`, `<details>` + Tailwind | Fewer dependencies; sufficient for single-user desktop use |
| — | Added `GET /api/statuses` (all), `GET /api/projects/by-key/:key`, `DELETE /api/sprints/:id` (planned only, issues → backlog with activity) | Needed by the cross-project sprint board, key-based routes, and sprint planning |
| Board shows all issues | Done column shows issues completed in the last 14 days unless "Show all done" is ticked | Keeps boards usable over months |
| Backlog lists all issues | Backlog lists story/task/bug only; epics and subtasks excluded | Matches Jira; subtasks follow their parent (rule 3) |
| Optimistic move via `setQueryData` | `SortableLists` holds optimistic order locally; on rejection it restores the pre-drag order, then a refetch reconciles | Simpler across many list queries; covered by the e2e rollback test |
| Prod server compiled | Server runs from source via `tsx` in production too | No build step for a local app |
| — | Escape inside a text field only blurs it (doesn't close the panel) | Avoids losing context while editing |

## Tech debt / follow-ups
- ~~`drizzle-kit` → old `esbuild` (4 moderate audit findings)~~: resolved 2026-11-28 with an npm override (see security decisions). `npm audit`: 0.
- Web bundle is about 620 KB (191 KB gzip), unsplit by decision (2026-11-28): localhost serving makes transfer irrelevant and nearly all code is needed on first paint. `chunkSizeWarningLimit: 800` acts as a tripwire for heavy new deps.
- ~~TypeScript pinned to ~6.0.3~~: resolved by ADR-006 (TS 7 + oxlint).
- No component tests for IssuePanel, boards, or settings; covered indirectly by e2e only.
- **Product follow-up:** per spec, Today shows `planned_date = today` only. Items planned for a past day and not done drop off Today (they don't roll over). Consider an "Unfinished from earlier" group.
