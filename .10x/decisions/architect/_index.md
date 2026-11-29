# Principal Architect — Decisions Index

## Cross-cutting principles
- Layering: routes → services → repos; services own rules and transactions.
- One shared filter-criteria schema for lists, search, and saved filters.

## Active features
- [daily-planner](daily-planner.md): components, data flow, failure modes; ADR-001…004
- [today-carry-over](today-carry-over.md): Today carried-over group; ADR-005
- today-upcoming: Upcoming next 7 days on Today; ADR-007 (lowest precedence, earliest in-window date)
- [mcp-server](mcp-server.md): MCP server over the HTTP API; ADR-008
- activity-actor: request-scoped actor via AsyncLocalStorage, stamped in the single activity write path; ADR-009
