# Move the planner into the homelab monorepo — design (step 1 of 5)

**Date:** 2026-11-29 · **Size:** project · **Status:** answers from the builder check folded in; awaiting the user's approval

## Intent

The planner is going to run in the user's homelab (Windows PC, Docker Compose, Traefik, shared
Postgres, homelab accounts) and gain a shared WebSocket live-updates service used by every homelab
app. Those later steps are cross-cutting (event contracts shared between the live-updates service
and apps, gateway routes, telemetry, deploy), so the user decided to move the planner **into the
homelab Nx monorepo** (`~/WebstormProjects/turbo/homelab`, remote `git@github.com:dswhitely1/homelab.git`,
`main` at `cba3689` when this was written) first, then do the rest there.

The overall order (user-approved): **1. move (this doc)** → 2. Postgres storage → 3. accounts and
owners (private planner per user, built so sharing can be added) → 4. Docker image + homelab wiring
→ 5. shared live-updates service, and the planner switched onto it.

## Goal of this step

The planner lives in the homelab repo with its **git history**, builds, tests and runs there with
**no behaviour change**: still SQLite, still single-user, still `~/.jira-clone/` data, same UI, same
MCP tools. Homelab CI (`nx run-many -t lint test build typecheck`, `nx format:check`) passes with
the planner included, and the planner's Playwright e2e runs as an Nx target.

## Non-goals (later steps)

Postgres, accounts, Docker/compose/Traefik/gateway, the live-updates service, moving the planner's
web onto the portal's look. No refactors "while we're here" beyond what the toolchain move forces.

## Anti-goals

- Touching the user's in-progress homelab work: branch `infra/deploy-bills-images` has uncommitted
  changes. Nothing in this step may modify that working tree.
- Losing history: `git log --follow` on a moved planner file must reach back into this repo's
  commits.
- Pointing anything at the user's real data (`~/.jira-clone/`) from tests or scripts.

## Current state

**Planner (this repo):** npm workspaces `shared/`, `server/`, `web/`, `mcp/`, plus `e2e/`. ESM
(`"type": "module"`). TypeScript 7 (`tsgo`) with per-package `tsc -p`. oxlint (type-aware via
tsgolint) with custom rules (native-dialog ban, no-floating-promises). Prettier `printWidth 100,
singleQuote, trailingComma all`. Vitest (190 tests), Playwright (17 e2e; the `webServer` builds into
`web/dist-e2e`). `npm run check` is the gate. GitHub Actions CI. `.mcp.json` runs `npm run -s mcp`.
Design docs and ADRs in `.10x/`. Packages named `@planner/*`.

**Homelab:** pnpm workspaces `apps/*`, `packages/*`. Nx 23.1 with plugins `@nx/js/typescript`,
`@nx/eslint/plugin`, `@nx/jest/plugin`, `@nx/docker`, `@nx/vite/plugin`, `@nx/vitest` (inferred
targets). TypeScript ~6.0 with project references (`composite`, `module nodenext`,
`customConditions: ["@homelab/source"]`). ESLint 9 flat config + typescript-eslint. Jest for most
services; Vitest available. Prettier `singleQuote` (default width 80). Services are Express 5 +
Drizzle 0.45 + `pg`, each with its own migrations table. No `.mcp.json` at the root yet.

## Approaches (for the move itself)

1. **`nx import` of the whole repo into `apps/planner/`, then adapt in place — chosen.** Keeps
   history (the import rewrites paths and merges), with one reviewable import commit followed by
   small "adapt" commits.
2. **Copy files without history.** Simple, but loses ten ADRs' worth of traceable history. Rejected
   because history was an explicit reason this was acceptable.
3. **Git subtree / submodule.** Subtree is essentially option 1 without Nx's help. A submodule keeps
   the repos separate, which defeats the reason for moving. Rejected.

## Design

### Where the work happens

- **`jira-clone` is frozen** from the import until the merge *(user's decision)*. No planner commits
  land there. Any planner fix goes on `planner/import`. The user keeps *running* the planner from
  `jira-clone` until the merge. Before importing, this design doc is committed in `jira-clone` so it
  comes across with the history.

- A **separate git worktree** of the homelab repo, on a new branch `planner/import` created from
  `main` (e.g. `../homelab-planner-import`). The user's existing checkout and its uncommitted bills
  work are never touched.
- When ready: **push `planner/import` and open a PR** *(user's decision)*. Homelab CI, including the
  new e2e job, must pass on the PR. Merging is the user's call.

### Layout in the monorepo

Imported under one folder, keeping the planner's internal structure:

```
apps/planner/
  shared/   → @homelab/planner-shared   (planner-internal schemas; not packages/contracts)
  server/   → @homelab/planner-server
  web/      → @homelab/planner-web
  mcp/      → @homelab/planner-mcp
  e2e/      → @homelab/planner-e2e      (Playwright)
docs/planner/   ← the planner's .10x/ (ADRs, specs, decisions, reviews, status) + runbook.md
apps/planner/README.md  ← the planner README
```

- `pnpm-workspace.yaml` adds `'apps/planner/*'`.
- Package scope renamed `@planner/*` → `@homelab/planner-*` (imports updated). This matches the
  homelab's naming, and Nx project names follow.
- Cross-app event types for step 5 will go in `packages/contracts`. `planner-shared` stays the
  planner's own API schemas.

### Toolchain decisions

| Concern | Decision | Why |
| --- | --- | --- |
| Package manager | pnpm; drop `package-lock.json` and npm `overrides` (re-express as pnpm `overrides` only if `pnpm audit` needs it) | one lockfile |
| TypeScript | Move the planner to the homelab's **~6.0** (`tsc`). Planner tsconfigs extend `tsconfig.base.json` but **override `module`/`moduleResolution` to `ESNext`/`Bundler`** (the code uses extensionless relative imports). This supersedes ADR-006's TS 7 part; record it as ADR-012 | one compiler per repo; `nodenext` would force `.js` on every import |
| Runtime / build | **Server and MCP keep running from source via `tsx`**, as today. Turn off or stub the inferred `@nx/js/typescript` build for them; `typecheck` still runs. Only `planner-web` has a real build (Vite). Compiling the server for production belongs to step 4 (Docker) *(Claude's call)* | no behaviour change; paths like `../../web/dist` and the drizzle folder stay valid |
| Module format | Keep ESM for planner packages (`"type": "module"`) | avoid a CJS port |
| Lint | Adopt the homelab's **ESLint** flat config for planner projects; port the planner rules (no native `confirm/alert/prompt`, `no-floating-promises`, `no-misused-promises`, `consistent-type-imports`, react-hooks) via typescript-eslint/react-hooks; drop oxlint | one linter in the repo; tsgolint requires TS 7 |
| Unit tests | Keep **Vitest** via `@nx/vitest`, **moving the planner down to the homelab's versions** (Vitest ~4.1, jsdom ^27, jest-dom ^7). Check: all 190 pass, none skipped. If that breaks, stop and ask before touching the homelab's root versions *(Claude's call)* | one Vitest in the repo; `@nx/vitest` 23.1 targets Vitest 4 |
| e2e | Add `@nx/playwright`; `planner-e2e` target builds the web into `dist-e2e` and starts the server with a temp `PLANNER_DATA_DIR` (as today) | keep the 17 journeys and real-server API checks |
| Format | Homelab Prettier config; one dedicated "reformat" commit after the import | keep the import commit a pure move |
| Server framework | Keep **Hono** | no reason to port to Express now |
| CI | Planner targets run in the homelab `ci.yml` (`lint test build typecheck`); add an `e2e` job (Playwright + browsers) for planner-e2e | replaces this repo's CI |

### Running it during and after the move

- Dev and start commands become Nx targets (e.g. `pnpm nx serve planner-server`,
  `pnpm nx run planner-server:start`, a root `pnpm planner:start` shortcut). Same port 4317, same
  `~/.jira-clone/` data dir, same backup/restore CLIs as Nx targets or pnpm scripts.
- **MCP:** add a root `.mcp.json` with the `planner` server pointing at the built
  `apps/planner/mcp`. Move the planner section of `CLAUDE.md` into the homelab `CLAUDE.md`
  (gate: `pnpm nx run-many -t lint test typecheck build -p 'planner-*'` plus `planner-e2e:e2e`).
- **Docs:** `npm run …` references (README, runbook, the restore error message) become the new
  commands. The local `.claude/` folder doesn't move *(Claude's call)*.
- **This repo (`jira-clone`)** after the merge: README points to the new home; archiving it on
  GitHub is the user's call. Until the merge, the user keeps running the planner from here.

## Verification (definition of done)

- `git log --follow apps/planner/server/src/app.ts` shows pre-import commits (e.g. `de0f286`).
- Homelab `pnpm install --frozen-lockfile`, `nx format:check --all`, and
  `nx run-many -t lint test build typecheck` all pass.
- `planner-e2e:e2e` passes (17 journeys + API checks) against a temp data dir.
- Unit test count equals the pre-move count (190), with none skipped.
- **Real-data smoke, run by the user** from a checklist the builder provides *(Claude's call; project
  rules forbid the builder starting the app or pointing anything at real data)*. Stop the
  `jira-clone` instance first (both use port 4317). Back up (`npm run backup` from `jira-clone`).
  Start from the homelab checkout. Check `/api/health`, `/api/today` and the MCP `today` tool. Note
  that startup runs any pending migrations: none are expected in this step.
- The homelab PR's CI is green.
- The user's original homelab checkout shows the same `git status` as before.

## Left to the builder

Exact Nx target names and inferred-vs-explicit targets; how the ESLint rules are expressed; the
split into commits after the import; whether `@nx/playwright` or a plain `nx:run-commands` target
runs e2e; tsconfig details needed for ESM + project references.
