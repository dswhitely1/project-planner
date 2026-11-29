# Planner

> **This repo has moved.** The planner now lives in the homelab monorepo: [`dswhitely1/homelab`](https://github.com/dswhitely1/homelab) under `apps/planner/` (docs in `docs/planner/`), merged in homelab#28 on 2026-11-29. The full pre-move history is kept here and in the homelab tag `planner-history`. This repo is frozen and no longer updated; run the planner from the homelab with `pnpm planner:start`.

A personal, Jira-style project planner that runs locally: projects with keyed issues, Kanban boards, weekly sprints, epics and subtasks, comments and history, full-text search with saved filters, keyboard shortcuts, and a **Today** view built on a per-issue "planned for" date.

Single user, no accounts. The server only listens on `127.0.0.1`.

## Quick start

```sh
npm install
npm run build   # build the web app
npm start       # http://127.0.0.1:4317
```

Development, with hot reload (web on :5173, API on :4317):

```sh
npm run dev
```

## Your data

- Everything lives in `~/.jira-clone/planner.db` (SQLite). Set `PLANNER_DATA_DIR` to put it somewhere else.
- Before applying a schema migration, the server backs up the database to `~/.jira-clone/backups/` and keeps the 5 most recent copies.
- `npm run backup` takes a manual backup at any time. `npm run restore -- <backup.db>` restores one; stop the planner first.
- The data directory is private to your user (0700).
- Server logs go to `~/.jira-clone/logs/server.log`, rotated at 5 MB.
- `PORT` changes the port (default `4317`).

Upgrades, rollbacks, and what to do if it won't start are in [docs/runbook.md](docs/runbook.md).

## Keyboard shortcuts

| Key                   | Action                        |
| --------------------- | ----------------------------- |
| `c`                   | Create issue                  |
| `/`                   | Search                        |
| `g t` / `g b` / `g s` | Go to Today / Board / Backlog |
| `j` / `k`             | Move selection                |
| `Enter`               | Open selected issue           |
| `e`                   | Edit title                    |
| `.`                   | Mark selected issue done      |
| `Esc`                 | Close panel or dialog         |
| `?`                   | Show all shortcuts            |

## Start at login (optional, macOS)

Save the following as `~/Library/LaunchAgents/local.planner.plist`, adjusting the path, then run `launchctl load ~/Library/LaunchAgents/local.planner.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>Label</key><string>local.planner</string>
    <key>WorkingDirectory</key><string>/path/to/jira-clone</string>
    <key>ProgramArguments</key>
    <array><string>/bin/zsh</string><string>-lc</string><string>npm start</string></array>
    <key>RunAtLoad</key><true/>
    <key>KeepAlive</key><true/>
    <key>StandardErrorPath</key><string>/tmp/planner.err.log</string>
  </dict>
</plist>
```

## Using it from Claude Code (MCP)

The repo includes an MCP server (`mcp/`) so Claude can use the planner like Jira: see today's plan, search and read issues, create issues, move status, and comment. It's registered in `.mcp.json`; Claude Code asks you to approve it the first time you open the project.

- The planner must be running (`npm start`). The MCP server talks to it over HTTP, so every change follows the same rules and shows up in the issue's activity.
- Tools: `today`, `search_issues`, `get_issue`, `list_projects`, `create_issue`, `update_issue`, `move_issue`, `add_comment`. There are no delete tools by design.
- Changes Claude makes show **Claude** in each issue's history (You for yours), and comments show their author (You or Claude). Usage conventions are in `CLAUDE.md`.
- Different port? Set `PLANNER_URL` in `.mcp.json`.

## Live updates

Open views update by themselves when something changes elsewhere: Claude through the MCP server, another tab, or a script calling the API. No refresh needed. On boards and the backlog, a card moved or added that way glides to its new spot and gets a brief highlight. Your own changes in the tab you're using never animate. With "reduce motion" turned on in your OS, cards highlight without gliding.

- It works over one Server-Sent Events connection per tab (`GET /api/events`), which carries only "what kind of thing changed, and who". Views then refetch through the normal API (ADR-011).
- **Use one planner tab.** Browsers allow about 6 connections per server, and each planner tab keeps one open. With around 6 or more planner tabs open, requests start to hang. Close extra tabs if that happens.
- What you're typing in a field (title, estimate, description, a comment) is never overwritten by a live update. If someone else changed the same field meanwhile, your save wins.

## Development

```sh
npm run check   # typecheck + lint + format check + unit/integration + e2e
npm test        # unit/integration only (Vitest)
npm run test:e2e
```

Layout: `shared/` (Zod contracts), `server/` (Hono + Drizzle + SQLite), `web/` (React + TanStack). Design docs and ADRs are in `.10x/`.
