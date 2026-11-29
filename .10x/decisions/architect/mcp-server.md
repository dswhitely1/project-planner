# Principal Architect — mcp-server

**Date:** 2026-11-28 · **ADR:** 008

## Components
- `mcp/src/client.ts`: typed HTTP client over `/api`. It resolves keys and names to IDs (project key → id, status name/category → id, label names → ids, sprint name → id, parent key → id) and maps errors and "server down" to `PlannerError`.
- `mcp/src/format.ts`: compact text rendering of issues, Today, and issue details.
- `mcp/src/tools.ts`: `registerTools(server, client)`, with each tool's Zod input schema and annotations.
- `mcp/src/index.ts`: stdio entrypoint.

## Boundaries
The MCP package depends on `@planner/shared` (types/schemas) and HTTP only. No import from `server/`, except tests, which boot the real app on a random port.

## Failure modes
| Failure | Behavior |
|---|---|
| Planner not running | Tool result `isError`: "Planner isn't running at … start it with `npm start`" |
| Unknown key/name | `isError` listing valid options (e.g. available statuses) |
| API 4xx | `isError` with the server's message (e.g. hierarchy rule) |
