# SDE — activity-actor

**Date:** 2026-11-28 · **ADR:** 009

## Built
- Migration `0002_activity_actor.sql`: `ALTER TABLE activity ADD actor text DEFAULT 'user' NOT NULL`.
- `server/src/lib/actor.ts`:
  - `AsyncLocalStorage` actor context
  - `actorContext` middleware on `/api/*` (validates `X-Planner-Actor` against `^[a-z0-9-]{1,32}$`, else 400)
  - `currentActor()`, and `runAsActor()` for scripts and tests
- `activity.record()` stamps `actor` (the single write path, so every activity row is covered). `Activity.actor` added to the shared schema.
- MCP client sends `X-Planner-Actor: claude`; `get_issue` history lines show `[actor]`.
- Issue panel history shows a **You** / **Claude** badge per entry.

## Verification
- Server (5): default `user`; header on create/update/move/comment; cascaded activity (sprint close) attributed to the caller; malformed values → 400 with nothing written; `runAsActor` scoping.
- MCP: all MCP-made changes recorded as `claude`; a header-less (browser-like) change recorded as `user`, against the real HTTP server.
- E2E 7: the panel shows Claude for the API change and You for the UI change.
- **Upgrade path on a pre-existing DB:** pre-migration backup written; 4/4 old activity rows kept as `user`; migrations 2 → 3.
- `npm run check`: PASS (126 unit/integration, 12 e2e).

## Debt
- Comments have no author column; they keep the `[Claude]` prefix. The comment activity row is attributed.
