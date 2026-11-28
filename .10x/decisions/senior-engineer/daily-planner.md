# Senior Engineer — daily-planner

**Date:** 2026-11-28

## Approach per task
- **T1:** Root `tsconfig.base.json` (ES2023, NodeNext for server/shared, Bundler for web). Each package has its own tsconfig and `tsc -b` project refs. `shared` is consumed as source via workspace `exports` → `./src/index.ts` (no build step; Vite and tsx resolve TS directly). Server runs with `tsx` in dev and is bundled for prod with `tsc` output.
- **T2:** One file per domain under `shared/src/schemas/`. Export `XxxSchema` and `type Xxx = z.infer<...>`. `IssueCriteriaSchema` is the single filter shape.
- **T3:**
  - `drizzle-kit generate` produces `0000_*.sql`; add a custom migration for FTS5 + triggers.
  - `comments_text` in FTS is maintained by triggers on comments that recompute `group_concat` for the issue.
  - Migrations run via `drizzle-orm/better-sqlite3/migrator`.
  - Backup uses `db.backup(path)` from better-sqlite3.
- **T4:** `createApp(db)` returns a Hono app (testable via `app.request`); `main.ts` wires the data dir, migrations, and `serve()`.
- **T5–T10:** Services are functions `(db, input) => result` inside `db.transaction`. Since better-sqlite3 is synchronous, Drizzle's `db.transaction(tx => …)` stays synchronous; services are sync.
  - Hierarchy validation lives in one function `assertValidParent(type, parent)`.
  - Move: load the neighbors by id, `generateKeyBetween(before?.rank ?? null, after?.rank ?? null)`.
  - Today: three queries then de-dup by precedence in TS (simpler than one big SQL).
  - Criteria → Drizzle `and(...)` builder shared by list and search.
- **T11:** TanStack Router with code-based routes (no file-based codegen, to keep it simple). Issue panel driven by an `?issue=KEY` search param so it overlays any view; `/issue/:key` redirects to it.
- **T14/T15:** dnd-kit `DndContext` + `SortableContext` per column/section. On drag end, compute `beforeId`/`afterId` from the target list, then optimistic `setQueryData`, then POST `/move`, rolling back on error.
- **T17:** a tiny hotkey hook with a sequence buffer (for `g t`) and an editable-target guard.

## Tricky parts
- Ranking within a filtered column: neighbors are taken from what the user sees. This is fine because the global order stays consistent (ADR-003).
- Close sprint: subtasks follow their parents; done issues stay in the closed sprint.
- Dates: compute "today" in the browser (`toLocaleDateString('en-CA')`) and pass it to the server.
