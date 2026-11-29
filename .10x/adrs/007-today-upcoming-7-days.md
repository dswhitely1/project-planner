# ADR-007: Upcoming (next 7 days) on Today

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** daily-planner (today-upcoming)
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
Today only shows work for today or earlier. With nothing planned today, the user can't see pressing deadlines later in the week. The user chose to include due **or** planned items for the next 7 days, grouped by day (2026-11-28).

## Decision
- `GET /api/today` gains `upcoming: { date: string; issues: Issue[] }[]`: non-done issues in non-archived projects with `dueDate` or `plannedDate` in **(D, D+7]**.
- An issue's day is the **earliest** of its planned/due dates inside the window. Only days with items are returned, in date order.
- Precedence: overdue > carriedOver > today > inProgress > upcoming. Each issue still appears exactly once.
- Within a day: issues **due** that day first, then priority, then rank.
- The UI shows day headers ("Tomorrow", "Wed, Dec 2"), a `due <day>` highlight when the due date is in the window, and a per-row "Do today" action. An empty state reads "Nothing due or planned in the next 7 days."
- Additive response change; no schema change. Uses the existing `issues(due_date)` and `issues(planned_date)` indexes.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Due dates only | Focused on deadlines | Hides planned-ahead work | User chose due or planned |
| Flat list with dates | Simpler UI | Harder to see when the crunch is | User chose day grouping |
| Client computes from `/issues` criteria | No API change | Duplicates the precedence rules in the client | Grouping and exactly-once belong in one place (server) |
| Configurable window | Flexible | YAGNI | Fixed 7 days; revisit if asked |

## Consequences
- **Positive:** deadlines are visible ahead of time; Today answers "what's coming".
- **Negative:** Today gets longer; the section sits last so today's focus stays on top.
- **Risk:** an item may appear "late" (in In progress rather than Upcoming). Intentional, per exactly-once.

## Dependencies
Amends spec §3 "Today view query" (Amendment A2). Builds on ADR-005.
