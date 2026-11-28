# QA — Decisions Index

## Cross-cutting principles
- Real SQLite in tests, never mocked. E2E runs against the production build.
- Every bug gets a regression test. `npm run check` is the release gate.

## Active features
- [daily-planner](daily-planner.md): strategy, gates, 7 findings fixed; PASS
