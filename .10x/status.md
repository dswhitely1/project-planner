# Project Status — jira-clone

**Current phase:** Phase 6 — Delivery Complete ✅ (v1 shipped)
**Feature slug:** `daily-planner`
**Started:** 2026-11-28

## Goal
A Jira-style project tracker the user can use as their daily project planner.

## Phase checklist
- [x] Phase 0: Brainstorming — spec written + approved
- [x] Phase 1: Strategy
- [x] Phase 2: Design (ADRs)
- [x] Phase 3: Planning
- [x] Phase 4: Implementation
- [x] Phase 5: Verification
- [x] Phase 6: Delivery

## Tasks (daily-planner)
- [x] T1 Workspace scaffold
- [x] T2 shared schemas
- [x] T3 db schema, migrations, FTS, backup
- [x] T4 server core
- [x] T5 projects + statuses
- [x] T6 activity + labels
- [x] T7 issues CRUD + rules
- [x] T8 issue move + list criteria
- [x] T9 sprints
- [x] T10 comments, search, filters, today
- [x] T11 web scaffold + shell
- [x] T12 issue panel + create modal
- [x] T13 Today view
- [x] T14 boards
- [x] T15 backlog / sprint planning
- [x] T16 search/filters + project settings
- [x] T17 keyboard shortcuts
- [x] T18 e2e, check script, CI

## Verification snapshot (2026-11-28)
- `npm run check`: PASS (108 unit/integration, 6 e2e) at delivery
- QA: PASS after fixing 7 findings (`reviews/2026-11-28-qa-report.md`)
- Security: PASS after fixing 8 findings, none open (`reviews/2026-11-28-security-review.md`)
- Release readiness: READY

## Final sign-off (2026-11-28)
- Strategy, design (ADR-001–004), planning, implementation, verification, and delivery all complete.
- Ops: `docs/runbook.md`, `npm run backup` / `npm run restore`, startup integrity check.

## Open follow-ups (not blocking)
- ~~Code splitting~~: decided against it for a localhost-only app; warning limit raised to 800 KB as a tripwire (`web/vite.config.ts`). Revisit if hosted remotely.
- ~~drizzle-kit's dev-only esbuild advisory~~: resolved 2026-11-28 via npm `overrides` (`npm audit`: 0 vulnerabilities).

## Done: today-carry-over (ADR-005), 2026-11-28
- [x] Server: carriedOver group + tests
- [x] Web: Carried over section, Do today / Move all
- [x] Verify: `npm run check` PASS (110 unit/integration, 7 e2e)

## Done: tooling migration (ADR-006), 2026-11-28
- [x] TypeScript 7 + oxlint/tsgolint; `npm run check` PASS (110 + 7 e2e)

## Incident (2026-11-28): all DELETEs returned 415, fixed
- See `reviews/2026-11-28-incident-delete-415.md`. `npm run check` PASS (110 + 10 e2e).

## Done: today-upcoming (ADR-007), 2026-11-28
- [x] Server: upcoming groups + tests
- [x] Web: Upcoming section grouped by day
- [x] Verify: `npm run check` PASS (114 unit/integration, 11 e2e); pushed, CI green

## Done: mcp-server (ADR-008), 2026-11-28
- [x] M1 package scaffold + HTTP client with key/name resolution
- [x] M2 tools + formatting
- [x] M3 tests (in-memory MCP client against the real HTTP server)
- [x] M4 .mcp.json, CLAUDE.md policy, README; `npm run check` PASS (121 + 11 e2e); pushed

## Done: activity-actor (ADR-009), 2026-11-28
- [x] Migration + actor context + header validation (server tests)
- [x] MCP client sends actor; get_issue shows it
- [x] UI shows You/Claude in history
- [x] Verified (incl. upgrade of an existing DB); `npm run check` PASS (126 + 12 e2e); pushed

## Done: comment-author (ADR-010), 2026-11-28
- [x] Migrations (column + backfill) + service + tests
- [x] MCP drops prefix, shows author
- [x] UI badge; upgrade verified; `npm run check` PASS (129 + 12 e2e); pushed

## Done: confirm-dialogs (PLAN-2), 2026-11-28
Design: `specs/2026-11-28-confirm-dialogs-design.md`
- [x] PLAN-3 DialogProvider + useConfirm/usePrompt (`a5f1f10`)
- [x] PLAN-4 5 delete confirms in-app; hotkeys no longer swallow Esc inside dialogs (`368b036`)
- [x] PLAN-5 saved-filter name/rename prompts in-app (`bf48c17`)
- [x] PLAN-6 e2e drives in-app dialogs (tests 5, 6, 8); oxlint bans native confirm/alert/prompt; `npm run check` PASS (142 + 13 e2e)

## Fixed: PLAN-7, blank page after a rebuild, 2026-11-28
- `index.html` is read per request (last good copy kept) with `no-cache`; missing `/assets/*` → 404; e2e builds into `web/dist-e2e` (`PLANNER_WEB_DIR`) (`de0f286`)

## Done: realtime-updates (ADR-011, PLAN-8), 2026-11-28
Design: `specs/2026-11-28-realtime-updates-design.md`
- [x] PLAN-9 server SSE change stream + `X-Planner-Client` (`6c2a264`)
- [x] PLAN-10 web live subscription; DraftInput editing safety (`7ac90f6`)
- [x] PLAN-11 FLIP glide + highlight for remote changes only (`2cf63e8`)
- [x] PLAN-12 e2e (board test 9, backlog test 10), README/runbook, status; `npm run check` PASS
- Known limits: about 6 or more planner tabs exhaust browser connections (documented); a project/sprint/filter switch within 3 s of a remote change may flash incoming cards once.

## Moving to homelab (2026-11-29): this repo is frozen from here
The planner is moving into the homelab monorepo (`apps/planner/`, docs in `docs/planner/`). Design: `specs/2026-11-29-move-to-homelab-design.md`; plan: `plans/2026-11-29-move-to-homelab.md`. No planner commits land here after this one.

## Blockers
None.
