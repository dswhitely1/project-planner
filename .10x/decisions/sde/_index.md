# SDE — Decisions Index

## Cross-cutting principles
- Services own rules + transactions and call Drizzle directly (repo layer folded in; see daily-planner deviations).
- Every mutation writes activity in the same transaction (ADR-004).

## Active features
- [daily-planner](daily-planner.md): what was built, deviations, tech debt
- [today-carry-over](today-carry-over.md): carried-over group on Today (ADR-005)
- [today-upcoming](today-upcoming.md): Upcoming next 7 days on Today (ADR-007)
- [mcp-server](mcp-server.md): MCP server for Claude (ADR-008)
- [activity-actor](activity-actor.md): who made each change (ADR-009)
- [comment-author](comment-author.md): author on comments, prefix retired (ADR-010)
