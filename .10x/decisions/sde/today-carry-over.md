# SDE — today-carry-over

**Date:** 2026-11-28 · **ADR:** 005

## Built
- `TodaySchema.carriedOver`; `getToday` includes `planned_date < D` and groups with precedence overdue > carriedOver > today > inProgress; sorted by planned date, then priority, then rank.
- Today page: amber "Carried over" section showing "planned <date>", per-row Do today / Tomorrow (hover), and "Move all to today" (shown when more than 1 item; sequential PATCHes; disabled while running).
- j/k selection order includes the new section.

## Tests
- Server: carry-over grouping across a year boundary, precedence vs overdue/due-today/in-progress, done excluded.
- E2E 4b: Do today and Move all to today.
- `npm run check`: PASS (110 unit/integration, 7 e2e).

## Deviations / debt
None. The bulk move is N sequential requests, fine at personal scale. A bulk endpoint would be needed only if lists get large.
