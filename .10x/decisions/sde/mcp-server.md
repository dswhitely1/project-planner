# SDE — mcp-server

**Date:** 2026-11-28 · **ADR:** 008

## Built
- `mcp/` workspace: `client.ts`, `format.ts`, `tools.ts`, `server.ts`, and the stdio entrypoint `index.ts`.
- `client.ts` is a typed HTTP client. It resolves project keys, status names/categories, label names, sprint names ("active"/"backlog"), and parent keys to ids.
- `format.ts` renders compact text.
- `tools.ts` registers 8 tools with Zod inputs and read/write annotations.
- Registered in `.mcp.json` (`npx --no-install tsx mcp/src/index.ts`, `PLANNER_URL`).
- `CLAUDE.md`: when to use it and what Claude may change. README section added.

## Deviations
- None from ADR-008. Small addition: search/list output looks up parent keys for issues whose parent isn't in the result set, a gap found by tests.

## Tests
- `mcp/src/tools.test.ts` (7): a real MCP client over an in-memory transport, the MCP server, and the **real planner HTTP server** on a random port. Covers:
  - tool list and annotations, no delete tools
  - full lifecycle (create → today → move → comment → update → get) and that the activity log records it
  - search filters and name resolution
  - list_projects
  - upcoming in today
  - helpful errors (unknown project/status, hierarchy rule, not found, empty update)
  - planner-down message
- Manual: real stdio handshake with the exact `.mcp.json` command (tools listed, issue created).
- `npm run check`: PASS (121 unit/integration, 11 e2e).

## Debt / follow-ups
- Activity has no author field; attribution is via `[Claude]` comment prefix only. A future ADR could add `actor` to activity.
