# Realtime updates — design

**Date:** 2026-11-28 · **Size:** project (server + web + e2e) · **Status:** approved by the user (answers from the builder check folded in)
**Decision record:** ADR-011

## Intent

Changes made anywhere — Claude through the MCP server, another browser tab, a script hitting the API —
should show up in the open UI without a refresh. On boards, a card that moves because of someone
else's change should visibly glide to its new spot (and briefly highlight) so the user notices it,
rather than silently popping into a new column.

## Current state

- Every write, from every client (web UI, MCP server, scripts), goes through the one Hono server under
  `/api/*` (`server/src/app.ts`). The MCP server is a separate process that calls this HTTP API
  (ADR-008) with `X-Planner-Actor: claude`; the actor is available per request via `currentActor()`
  (ADR-009, `server/src/lib/actor.ts`).
- The web app reads through React Query. Keys live in `web/src/lib/queries.ts` (`keys`,
  `invalidateIssues()`); mutations invalidate on success. Today the only cross-client refresh is
  `refetchOnWindowFocus`.
- Boards (project board, sprint board, backlog) render through `web/src/components/SortableLists.tsx`
  (dnd-kit). It already **adopts new server order only when no drag is active**, so a refetch during
  a drag can't yank the card from under the pointer.
- CSP has `connect-src 'self'`, which allows a same-origin `EventSource`. `localOnly` rejects
  non-loopback `Host` headers (DNS rebinding) on every request, GETs included.

## Goals

- Any successful write is reflected in every open tab within ~1 s, with no reload.
- Board cards moved by someone else animate from their old position to the new one and get a brief
  highlight; newly appearing cards get the highlight.
- Changes made in **this tab** (drags, panel edits, the `.` mark-done hotkey, creating an issue,
  closing a sprint) never glide or flash — the user already knows about them. Only changes from
  elsewhere (Claude/MCP, another tab, scripts) do. *(User's decision.)*
- Missed events (sleep, server restart) self-heal on reconnect.
- No new runtime dependencies.

## Non-goals

- Collaborative editing / conflict resolution of text fields (single user; last write wins as today).
- A connection-status indicator, presence ("Claude is viewing…"), or notifications/toasts for remote
  changes.
- Pushing full entity payloads; events only say *what kind of thing changed*.
- Remote (non-localhost) deployment concerns.
- **Many open tabs.** The user runs one planner tab. Each tab holds one SSE connection, and
  browsers cap HTTP/1.1 at ~6 connections per host, so ~6+ planner tabs would stall all API
  requests. Accepted and documented (README/runbook); no tab-sharing of the stream. *(User's
  decision.)*

## Anti-goals (would make this a failure even if it "works")

- A card jumping while the user is dragging it.
- Text the user is typing (title, description, comment) being overwritten by a refetch mid-edit.
- Any change to the security posture: no CORS headers, no new way for a hostile page to read data.

## Approaches

1. **Server-Sent Events + query invalidation — chosen.** `GET /api/events` streams small
   "changed" events; the client invalidates matching React Query keys and refetches. Built into
   browsers (`EventSource`, auto-reconnect) and into Hono (`streamSSE`), one-way is all we need.
2. **WebSockets.** Also instant, but bidirectional is unnecessary, needs a library/upgrade handling
   in the Node adapter, and more code to secure.
3. **Polling** (`refetchInterval`). Least code, but laggy and constantly refetching; doesn't scale
   with the number of open queries.

## Design

### Server

- **Event bus** `server/src/lib/events.ts`: an in-process pub/sub (`subscribe(fn) → unsubscribe`,
  `publish(event)`). Single process, so no broker.
- **Event shape:** `{ scope, actor, client }` where `scope` is one of
  `issues | comments | sprints | labels | statuses | projects | filters`, `actor` is
  `currentActor()`, and `client` is the `X-Planner-Client` request header or `null`. No ids,
  titles or bodies (keeps the stream content-free).
- **Client id:** each browser tab generates a random id once per page load and sends it as
  `X-Planner-Client` on every API request (`web/src/lib/api.ts`). Validated like the actor header
  (`^[A-Za-z0-9-]{1,64}$`, 400 otherwise); optional, so MCP and scripts send none. Attribution only,
  not identity. Same-origin custom headers need no CORS changes; cross-origin pages still can't send
  it without a preflight the server never approves (ADR-009 reasoning).
- **Publishing — one place:** middleware on `/api/*` runs after the handler; if the method is not
  `GET`/`HEAD` and the response status is 2xx, it publishes one event. `scope` is derived from the
  path: the first segment after `/api/`, except nested `…/comments` routes map to `comments` and
  nested `…/statuses` routes map to `statuses`. Actor and client are read after the handler runs
  (still inside the request's actor context).
  Writes that touch several things (e.g. closing a sprint moves issues) are covered by the client's
  invalidation map below, not by multiple events.
- **Stream route** `GET /api/events` (Hono `streamSSE`):
  - sends `retry: 2000` and an initial `event: ready`;
  - forwards each bus event as `event: change`, `data: {"scope":…,"actor":…}`;
  - sends a comment heartbeat every 25 s so idle connections aren't dropped;
  - unsubscribes on client abort.
  - Same guards as every route (loopback `Host`); no CORS headers, so other origins can't read it.
- Graceful shutdown (`main.ts`) already `process.exit`s; open streams don't block it.

### Web

- **`useLiveUpdates()`** (`web/src/lib/live.ts`), mounted once in `Layout`:
  - opens `new EventSource('/api/events')`;
  - on `change`, collects scopes for ~100 ms (coalesces bursts, e.g. a drag move + activity), then
    invalidates per this map:

    | scope                 | invalidate                                                   |
    | --------------------- | ------------------------------------------------------------ |
    | `issues`, `comments`  | `invalidateIssues()` (issues, issue, activity, comments, today, search) |
    | `sprints`             | `sprints` + `invalidateIssues()`                             |
    | `labels`              | `labels` + `invalidateIssues()`                              |
    | `statuses`            | `statuses` + `invalidateIssues()`                            |
    | `projects`            | `projects` + `statuses` + `invalidateIssues()`               |
    | `filters`             | `filters`                                                    |

  - **events from this tab** (`client` equals this tab's id) are still applied (one harmless extra
    refetch) but are **not** marked remote;
  - **events from elsewhere** open a short "remote change" window (~3 s, long enough for the
    refetch to land) in a tiny shared store that `SortableLists` reads;

  - on `ready` after a reconnect (i.e. not the first), invalidates everything to catch up on missed
    events;
  - closes the stream on unmount.
- **Editing safety:** text fields in the issue panel must keep local draft state while focused; a
  refetch updates the field only when it isn't being edited. (Builder: verify the current panel
  inputs behave this way; fix where they don't.)

### Card motion

- In `SortableLists`, a small FLIP helper: before each commit that changes positions, remember each
  card's rect (keyed by issue id); after the commit, for each card whose rect moved, play
  `element.animate([{ transform: 'translate(dx, dy)' }, { transform: 'none' }], ~250 ms ease-out)`.
- Glide and highlight run **only when new server order is adopted inside a remote-change window**
  (see Web). So nothing animates on first load, on switching project/sprint/filters, or for this
  tab's own changes (drag, panel, hotkey, create, close sprint).
- Cards that moved, or newly appeared, under that rule get a ~1.5 s highlight (ring that fades),
  marked with `data-live-moved` for tests.
- Never while a drag is active (server order isn't adopted mid-drag anyway).
- Rects must be measured relative to the scroll container so scrolling between updates doesn't look
  like movement.
- `prefers-reduced-motion: reduce` → no glide, highlight only.

## Testing

- **Server unit:** bus subscribe/publish/unsubscribe; middleware publishes on 2xx writes only (not
  GET, not 4xx/5xx) with the right scope, actor and client; invalid `X-Planner-Client` → 400.
- **Real server (transport rule, CLAUDE.md):** `e2e/api.spec.ts` — open `/api/events` with a
  streaming fetch, `POST` an issue with `X-Planner-Actor: claude`, assert a `change` event
  `{scope:"issues", actor:"claude", client:null}` arrives; assert the response is `text/event-stream` and carries
  no `Access-Control-Allow-Origin`.
- **Web unit:** scope→invalidation map and coalescing (fake EventSource); reconnect invalidates all;
  own-client events don't open the remote window, others do; API client sends `X-Planner-Client`.
- **e2e journey:** open a project board, move an issue to Done via the API as `claude`, expect the
  card in the Done column within 2 s without reload and marked `data-live-moved`; a user drag and a
  panel status change in the same tab do not get the mark.
- Gate: `npm run check`.

## Left to the builder

Exact timings/easing and highlight styling; whether the FLIP helper is a hook or a small module;
heartbeat interval; how the web unit test fakes `EventSource`; file names inside the chosen
directories.
