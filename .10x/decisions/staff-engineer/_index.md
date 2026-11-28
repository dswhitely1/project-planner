# Staff Engineer — Decisions Index

## Cross-cutting principles
- TS strict + noUncheckedIndexedAccess; ESM; Zod at every boundary.
- `AppError` + one error middleware; error envelope `{ error: { code, message, details? } }`.
- TypeScript 7 + oxlint (type-aware via tsgolint), per ADR-006. Lint runs with `--deny-warnings`; prefer fixing deps over disable comments.

## Active features
- [daily-planner](daily-planner.md): toolchain versions, conventions, cross-cutting concerns
- [tooling](tooling.md): oxlint + TypeScript 7 migration (ADR-006)
