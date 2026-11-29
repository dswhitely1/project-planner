# ADR-011: Realtime updates over Server-Sent Events

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** realtime-updates
**Author:** Claude (Architect + Staff Engineer)
**Design:** `specs/2026-11-28-realtime-updates-design.md`

## Context
With the MCP server (ADR-008), Claude changes issues while the user has the board open. The UI only learns about it on window focus or a reload. The user wants issues to update, and cards to move on the board, in realtime. Every write already flows through the one local Hono server, and the web app reads through React Query.

## Decision
- **Transport:** `GET /api/events` as Server-Sent Events (Hono `streamSSE`, browser `EventSource`). One-way, auto-reconnecting, and no new dependencies.
- **Events are content-free hints:** `{ scope, actor, client }`, published by one `/api/*` middleware after any 2xx non-GET response, through an in-process bus. Clients refetch through their existing queries. No entity payloads cross the stream.
- **Client:** one `useLiveUpdates()` in `Layout` maps scope → React Query invalidations, coalesced over about 100 ms. A reconnect invalidates everything.
- **Tab id:** each tab sends a random `X-Planner-Client` header (validated, optional), so a tab can tell its own changes from others'. MCP and scripts send none.
- **Motion:** FLIP glide plus a brief highlight in `SortableLists`, only for order adopted inside a short window after an event from *another* client. This tab's own changes (drag, panel, hotkey) never animate. Respects `prefers-reduced-motion`. Server order is still never adopted mid-drag (existing behaviour).
- **Security:** same guards as all routes (loopback `Host`). The stream gets no CORS headers, so other origins can't read it. The stream reveals only that something changed and who changed it.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| WebSockets | Instant, bidirectional | Upgrade handling in the Node adapter, a library, more surface to secure | Only server→client is needed |
| Polling (`refetchInterval`) | Trivial | Laggy, constant refetching of every active query | Doesn't feel realtime and wastes work |
| Push full entities and patch the cache | Fewer refetches | Duplicates server logic for derived views (today, search, ranks) | Invalidation is simpler and always correct |
| Publish from the activity log (ADR-004) | Fine-grained | Sprints, labels, filters and statuses don't write activity | Middleware covers every write in one place |

## Consequences
- **Positive:** edits by Claude, other tabs and scripts appear within about 1 s; one publish point means no write can be missed.
- **Negative:** coarse invalidation refetches a bit more than strictly needed, and the originating tab refetches its own change once. Both are negligible on localhost.
- **Limit:** one SSE connection per tab. Around 6 or more planner tabs exhaust the browser's per-host HTTP/1.1 connections and stall the app. The user runs one tab; this is documented rather than engineered around (a leader tab plus `BroadcastChannel` would remove it).
- **Risk:** a refetch overwriting text being edited. Mitigated by keeping local drafts while fields are focused, which is verified as part of the work.
