# Planner (jira-clone)

Personal, local Jira-style planner. Layout: `shared/` (Zod contracts), `server/` (Hono + Drizzle + SQLite), `web/` (React + TanStack), `mcp/` (MCP server), `e2e/` (Playwright). Design docs and ADRs live in `.10x/`.

- Gate before committing: `npm run check` (typecheck, oxlint, prettier, Vitest, Playwright).
- Transport-level behaviour (headers, bodies, guards) must be tested against the real server (`e2e/api.spec.ts`, `mcp/src/tools.test.ts`), not only `app.request`.
- The user's real data is in `~/.jira-clone/`. Never point tests or scripts at it; use a temp `PLANNER_DATA_DIR`.

## Using the planner from Claude (MCP server `planner`, ADR-008)

The `planner` MCP server (`.mcp.json`) talks to the running app at `http://127.0.0.1:4317`. If tools say it isn't reachable, ask the user to run `npm start` (don't start it in the background yourself).

**When to use it**

- At the start of a work session, call `today` to see what's planned, in progress and coming up.
- When the user names an issue ("work on HOME-12"), call `get_issue` first.
- When you discover a bug, TODO or follow-up you won't fix now, `create_issue` for it (in the project the user is working in; for this codebase use project `PLAN` if it exists, otherwise ask which project).

**What you may change**

- Read, search, create issues and comment freely.
- Move an issue to In Progress when you start working on it at the user's request.
- Move to Done only after the work is finished **and verified** (tests/check pass), or when the user asks.
- When finishing an issue, `add_comment` with what changed, commit hashes, and verification results.
- Don't reprioritize, reschedule, or retitle the user's issues unless asked.
- There are no delete tools by design. Deleting is the user's call, in the UI.
