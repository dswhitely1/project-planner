# SDE — today-upcoming

**Date:** 2026-11-28 · **ADR:** 007

## Built
- `TodaySchema.upcoming: { date, issues }[]`.
- `getToday` adds the (D, D+7] window to its query and places each issue on its earliest in-window planned/due date.
- In-progress membership is now computed explicitly (category + active sprint) instead of "whatever's left over", since the query also returns upcoming candidates.
- Today page: "Upcoming (next 7 days)" with day headers (Tomorrow / "Wed, Dec 2"), a `due` / `due <day>` highlight, a "planned" tag, a Do today action (hover), and an empty state. j/k selection includes upcoming rows.

## Tests
- Server: grouping by earliest date, window edges (day 7 included, day 8 excluded), done excluded, exactly-once vs in-progress/today/carried-over, due-first ordering, year boundary.
- E2E 4c: grouping, due highlight, out-of-window exclusion, Do today. The Today journeys passed 15/15 across 5 repeats.
- `npm run check`: PASS (114 unit/integration, 11 e2e).

## Deviations / debt
None.
