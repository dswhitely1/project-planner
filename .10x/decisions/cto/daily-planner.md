# CTO — daily-planner

**Date:** 2026-11-28
**Spec:** `.10x/specs/2026-11-28-daily-planner-design.md`

## Problem
The user needs a single place to plan their week and day across several personal and work projects, with Jira-like structure (keyed issues, boards, sprints, epics) but built around daily planning.

## Build vs buy
| Option | Verdict |
|---|---|
| Jira Cloud free tier | Rejected: heavy UI, team-oriented, no "do date"/Today concept, data held by a vendor |
| Linear free tier | Rejected: strong UX, but cloud-only, opinionated workflow, no local data ownership |
| Self-hosted Plane (Docker) | Viable, but runs a multi-service stack for one user and isn't fitted to daily planning |
| **Build** | **Chosen.** User wants a tool fitted to their workflow (Today-first, keyboard-driven, local data) and accepts a 2–3 week build investment |

## Tech direction
- TypeScript end to end: React 19 + Vite + TanStack Router/Query (web), Hono on Node (API), Drizzle ORM + better-sqlite3 (data), Zod (contracts).
- Local-only deployment: one Node process on `127.0.0.1`, data in `~/.jira-clone/`.
- Boring, well-supported libraries; no services beyond the Node process.

## Risks
- **Scope creep** (it's a "Jira clone"). Mitigation: the out-of-scope list in the spec is binding; new features go back through brainstorming.
- **Data loss** in a daily-use tool. Mitigation: SQLite file outside the repo, automatic backups before migrations, `npm run backup`.
- **Maintenance burden** for one person. Mitigation: single language, layered modules, tests on all business rules.

## Opportunity cost
About 2–3 weeks of focused work. Accepted by the user, who chose to build all features in one go.
