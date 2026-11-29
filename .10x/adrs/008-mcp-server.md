# ADR-008: MCP server so Claude can use the planner like Jira

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** mcp-server
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
The user wants Claude (Claude Code) to work with the planner the way it works with Jira or Linear: read today's work, find and read issues, file issues it discovers, move status as it works, and leave comments. Raw `curl` against the REST API works but needs internal IDs and hand-built JSON.

## Decision
- New workspace package **`mcp/`**: a stdio MCP server (`@modelcontextprotocol/sdk` 1.32, Zod 4), run with `tsx`, registered in the project's **`.mcp.json`**.
- It is a thin **client of the HTTP API** (`PLANNER_URL`, default `http://127.0.0.1:4317`), never the DB, so keys, hierarchy and sprint rules, and the transactional activity log (ADR-004) stay enforced in one place.
- Tools are addressed by **issue keys, project keys, status/label/sprint names**, never numeric IDs. They return compact human-readable text.

| Tool | Kind |
|---|---|
| `today` | read: overdue, carried over, today, in progress, upcoming 7 days |
| `search_issues` | read: text + project/status category/type/priority/sprint filters |
| `get_issue` | read: fields, description, children, comments, recent activity |
| `list_projects` | read: projects, their status columns, labels, open sprints |
| `create_issue` | write |
| `update_issue` | write: fields incl. labels/parent/sprint by name |
| `move_issue` | write: to a status name, or a category (`todo`/`in_progress`/`done`) |
| `add_comment` | write: body prefixed `**[Claude]**` for attribution |

- **No delete tools.** Deleting stays a deliberate human action in the UI.
- Tool annotations mark reads `readOnlyHint` and writes `destructiveHint: false`, so Claude Code's permission prompts apply per tool.
- **Behavioral policy** (documented in `CLAUDE.md`): read, create, and comment freely; change status when the user asks or when Claude has just finished and verified the work.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Raw curl via Bash | Zero code | IDs, JSON by hand, error-prone, noisy permission prompts | Poor ergonomics |
| CLI (`planner …`) | Useful for humans too | Claude parses text; no tool schemas | MCP gives typed tools natively |
| MCP server talking to SQLite directly | No running server needed | Duplicates every business rule; bypasses activity log; concurrent writer | Violates single source of truth |
| HTTP/SSE MCP transport | Shareable | Needs auth/port; overkill locally | stdio is the standard for local tools |

## Consequences
- **Positive:** Claude can use the planner natively, every change appears in issue history, and zero rules are duplicated.
- **Negative:** the planner must be running (tools say so clearly when it isn't). The activity log has no author field, so attribution is by `[Claude]` comments only.
- **Risk:** an over-eager agent changes too much. Mitigations: no delete tools, per-tool permission prompts, and the CLAUDE.md policy.

## Dependencies
Uses the REST API from spec §5 and ADR-001. Adding an "author" to activity later would need its own ADR.
