# Staff Engineer — Decisions Index

## Cross-cutting principles
- TS strict + noUncheckedIndexedAccess; ESM; Zod at every boundary.
- `AppError` + one error middleware; error envelope `{ error: { code, message, details? } }`.
- TypeScript pinned to ~6.0 until typescript-eslint supports TS 7.

## Active features
- [daily-planner](daily-planner.md): toolchain versions, conventions, cross-cutting concerns
