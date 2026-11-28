# ADR-005: Carry over unfinished planned work on Today

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** daily-planner (today-carry-over)
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
The v1 spec showed only `planned_date = today` on Today. Unfinished items planned for an earlier day disappeared from Today, which is easy to miss in a daily planner. The user chose to carry them over (2026-11-28).

## Decision
- `GET /api/today` gains a `carriedOver` group: non-done issues in non-archived projects with `planned_date < D` that aren't overdue.
- Precedence becomes overdue > carriedOver > today > inProgress; each issue still appears in exactly one group.
- `carriedOver` is sorted by planned date ascending, then priority, then rank.
- The change is additive to the response shape; no schema change.
- The UI section offers per-row "Do today" / "Tomorrow" and a "Move all to today" bulk action (sequential PATCHes of `plannedDate`).

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Auto-roll `planned_date` forward to today each day (write to DB) | Items simply appear in "Planned today" | Silently rewrites data; loses the "slipped" signal; needs a scheduler or a write on read | Hides slippage, which is useful information |
| Merge into "Planned today" with a badge | One fewer section | Mixes intent; harder to triage | A separate section makes re-planning explicit |
| Keep v1 behavior | No work | Items get lost | User chose carry-over |

## Consequences
- **Positive:** nothing planned is ever lost from view; slippage is visible.
- **Negative:** Today can grow if the user never re-plans. "Move all to today" mitigates this.
- **Risk:** large carry-over lists. The bulk action is sequential, which is fine at personal scale.

## Dependencies
Amends spec §3 "Today view query" and ADR-free v1 behavior. The response type `TodaySchema` changes in `shared/`.
