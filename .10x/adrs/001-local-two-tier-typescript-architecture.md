# ADR-001: Local two-tier TypeScript architecture (React SPA + Hono API in one process)

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** daily-planner
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
A single user needs a Jira-style planner on their Mac. Requirements: data owned locally and easy to back up; no auth or hosting; rich interactive UI (drag-and-drop, keyboard shortcuts, side panels); maintained by one person.

## Decision
- npm workspaces monorepo with three packages:
  - `shared/`: Zod schemas and inferred types; the API contract.
  - `server/`: Hono on `@hono/node-server`, bound to `127.0.0.1:4317`. Layered as routes → services → repos per domain module.
  - `web/`: React 19 SPA built with Vite, using TanStack Router and TanStack Query.
- In production, one Node process serves the built SPA as static files plus `/api/*`. In development, Vite proxies `/api` to the server.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Browser-only local-first (SQLite WASM / IndexedDB) | No server process | Data locked inside a browser profile; easy to lose; no scripting or CLI access | Unacceptable data-loss risk for a daily tool |
| Next.js App Router + server actions | One framework, less glue | Framework coupling; server components add complexity a local SPA doesn't need | Plain SPA + small API is simpler and easier to reason about |
| Desktop app (Tauri/Electron) | Native feel | Packaging and signing toolchain overhead | Not needed for v1; can wrap the SPA later |
| Adopt Plane/Linear | Zero build | Not fitted to daily planning; vendor or multi-service stack | User chose to build |

## Consequences
### Positive
- One language and shared contracts end to end.
- Trivial deploy (`npm start`); data is a single file.
- Layering keeps business rules testable without HTTP.

### Negative
- The server process must be running; a launchd agent is optional.
- Two build pipelines (Vite + tsc).

### Risks
- Port conflict on 4317. Mitigation: `PORT` env override and a clear startup error.
- Accidental LAN exposure. Mitigation: hard-bind to 127.0.0.1; the host is not configurable without a code change.

## Dependencies
- Constrains: no auth layer exists; adding multi-user later requires a new ADR.
