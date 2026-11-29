# ADR-009: Record who made each change (activity actor)

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** activity-actor
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
With the MCP server (ADR-008), both the user (via the UI) and Claude change issues. The activity log (ADR-004) records what changed but not who, so Claude's work is only identifiable through `[Claude]` comments. The user asked for an author on activity history. There are no user accounts (single-user, no auth, ADR-001).

## Decision
- **Schema:** `activity.actor TEXT NOT NULL DEFAULT 'user'`. An additive migration; existing rows become `user`. The pre-migration backup (ADR-002) applies.
- **Transport:** optional request header `X-Planner-Actor`, validated as `^[a-z0-9-]{1,32}$` (400 otherwise); missing means `user`. The browser UI sends none. The MCP client sends `claude`.
- **Propagation:** middleware runs each request inside an `AsyncLocalStorage` actor context. `activity.record()`, the single function that writes every activity row (ADR-004), reads the current actor (default `user`). Service signatures are unchanged.
- **API:** `Activity.actor: string`.
- **Display:** UI history shows "You" (`user`) / "Claude" (`claude`) / the raw value otherwise; MCP `get_issue` shows it per entry.
- **Not authentication:** the header is self-asserted attribution. Same trust model as before: local same-user processes are trusted. Cross-origin pages can't send custom headers without a CORS preflight, which the server never approves.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Pass `actor` explicitly through every service | Explicit data flow | ~15 signatures change; easy to miss one; noisy tests | ADR-004 already funnels every row through one helper, so context there can't be forgotten |
| Separate API token per actor | Real identity | Adds auth to a no-auth local app | Overkill; attribution is the goal |
| Comment prefix only (status quo) | No work | Field changes and moves aren't attributed | User asked for history attribution |
| Author on comments too | Complete | More scope; comments already carry `[Claude]` | Deferred; can extend later |

## Consequences
- **Positive:** every history entry says who did it; no service churn; tests can set an actor with `runAsActor`.
- **Negative:** implicit context: code outside a request (CLI scripts, direct service calls in tests) records `user` unless wrapped.
- **Risk:** async context loss. All services are synchronous within the request handler, so the context holds; covered by real-server tests.

## Dependencies
Extends ADR-004 and ADR-008. The migration runs with an automatic backup.
