# ADR-003: Fractional-index string ranks for issue ordering

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** daily-planner
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
Issues are reordered by drag-and-drop on boards and in the backlog. A single global order per issue must work in every view (a column is a filter of the global order).

## Decision
- `issues.rank` is a TEXT key from the `fractional-indexing` library (`generateKeyBetween(before, after)`).
- A move sends `beforeId` / `afterId`; the server reads the neighbors' ranks and writes one row.
- New issues get a rank after the current maximum.
- Views sort by `rank` (ties broken by `id`).

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Integer positions per column | Simple to read | A move rewrites N rows; per-view positions diverge | Write amplification, and multiple views need multiple orders |
| Float ranks | Simple | Precision runs out after repeated bisection | Fractional strings don't run out |

## Consequences
### Positive
- O(1) writes per move; one global order.
- Optimistic UI is easy, since the client can compute the same key.

### Negative
- Ranks are opaque strings and not human-readable.

### Risks
- Concurrent moves are a non-issue for a single user. Duplicate ranks are tolerated via the id tiebreak.

## Dependencies
- Depends on ADR-002.
