# Staff Engineer — daily-planner

**Date:** 2026-11-28

## Toolchain (verified 2026-11-28)
- Node 24, npm 11 workspaces.
- ~~TypeScript pinned to ~6.0.3~~. **Superseded by ADR-006 (2026-11-28):** TypeScript 7 (native `tsc`) + oxlint with oxlint-tsgolint for type-aware lint.
- Hono 4, @hono/node-server 2, Drizzle ORM 0.45 + drizzle-kit 0.31, better-sqlite3 13, Zod 4.
- React 19, Vite 8, TanStack Router 1 + Query 5, @dnd-kit/core 6 + sortable 10, Tailwind 4, Radix primitives.
- Vitest 5, Testing Library, Playwright 1.65, oxlint 1.95 + oxlint-tsgolint 7 (`.oxlintrc.json`), Prettier.

## Conventions
- `strict: true`, `noUncheckedIndexedAccess: true`. ESM everywhere (`"type": "module"`).
- File names in kebab-case; one module folder per domain; tests colocated as `*.test.ts(x)`.
- Server: routes contain no business logic. Services take a `Db` (or transaction) parameter for testability; no module-level singletons except the app composition root.
- Errors: throw `AppError(code, httpStatus, message, details?)`; a single Hono `onError` maps it to the envelope. Zod failures map to 400 `validation_error`.
- IDs are integer autoincrement. Timestamps are UTC ISO strings; calendar dates are `YYYY-MM-DD` text validated by a shared `zLocalDate`.
- All input crosses a Zod schema from `shared/`. The client parses responses with the same schemas in dev.
- Activity logging goes through `recordChanges` (ADR-004), never ad hoc.

## Cross-cutting concerns
- **Logging:** a small logger writing to stderr and a rotating `logs/server.log`; request logging in dev only.
- **Security:** bind 127.0.0.1; reject requests whose `Host` header isn't localhost or 127.0.0.1 (DNS-rebinding guard); render markdown with sanitization (no raw HTML).
- **Testing:** in-memory DB factory `createTestDb()` running real migrations.
