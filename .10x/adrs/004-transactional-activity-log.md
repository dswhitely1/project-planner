# ADR-004: Activity log written by services in the same transaction as the change

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** daily-planner
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
Each issue shows a timeline of every change (created, field changes, moves, comments). History must never disagree with the actual data.

## Decision
- Each mutating service method runs inside `db.transaction()`. It computes a diff of the fields it changed and inserts `activity` rows (`kind`, `field`, `from_value`, `to_value`) before committing.
- Repos never write activity; services do.
- Display values are stored resolved (e.g. the status name, not the id) so history stays readable after renames.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| SQL triggers write activity | Impossible to forget | Can't easily resolve display names or express semantic kinds like "moved"; logic hidden in SQL | Too opaque for business-level events |
| Event bus / async log | Decoupled | Not atomic; can drift | Consistency is the requirement |

## Consequences
### Positive
- History is always consistent; easy to test (assert activity rows per mutation).

### Negative
- Every new mutation must remember to log. Mitigation: a shared `recordChanges(tx, issueId, before, after, fields)` helper and a test per mutation.

### Risks
- Activity table growth: negligible for one user.

## Dependencies
- Depends on ADR-002 (transactions).
