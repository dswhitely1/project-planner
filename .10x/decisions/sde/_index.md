# SDE — Decisions Index

## Cross-cutting principles
- Services own rules + transactions and call Drizzle directly (repo layer folded in; see daily-planner deviations).
- Every mutation writes activity in the same transaction (ADR-004).

## Active features
- [daily-planner](daily-planner.md): what was built, deviations, tech debt
- [today-carry-over](today-carry-over.md): carried-over group on Today (ADR-005)
