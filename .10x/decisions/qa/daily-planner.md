# QA — daily-planner

**Date:** 2026-11-28
**Report:** `.10x/reviews/2026-11-28-qa-report.md`

## Test strategy
- **Server (Vitest):** real in-memory SQLite with real migrations; one test per business rule, plus regression tests for every QA finding (`qa-regressions.test.ts`).
- **Web (Vitest + Testing Library):** pure logic and isolated components (hotkeys, DnD helpers, FilterBuilder, Markdown).
- **E2E (Playwright):** against the **production build** with a throwaway data dir. 5 spec journeys plus rollback.

## Quality gates
- `npm run check` must pass: typecheck, lint, format, unit, e2e. CI runs the same.
- New business rules need a server test. Bugs get a regression test before the fix lands.

## Bugs found this phase
- 7 QA findings: 1 high, 4 medium, 2 low. All fixed (commit 99c9bc1).

## Status
PASS: 105 unit/integration and 6 e2e green on 2026-11-28.

## Addendum (2026-11-28)
- Flaky journey 3 root-caused (dnd-kit 50 ms post-drop click suppression) and fixed in `dragTo`; 80/80 across 8 repeats.
- Gap found: no real-server contract tests and no UI delete coverage, which let a high-severity regression through. Added `e2e/api.spec.ts` and journey 6. Now 10 e2e tests.

## Addendum (2026-11-28): MCP server
- 7 tool tests run against the real HTTP server (per the incident lesson), plus a manual stdio handshake. Now 121 unit/integration and 11 e2e.
