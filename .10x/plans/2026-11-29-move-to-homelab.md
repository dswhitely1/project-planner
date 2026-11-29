# Move the Planner into the Homelab Monorepo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The planner lives in `~/WebstormProjects/turbo/homelab` under `apps/planner/` with its git history, and builds, tests and runs there unchanged (SQLite, single user, `~/.jira-clone/`). Done when its PR's CI is green.

**Architecture:** `nx import` the `jira-clone` repo into `apps/planner/` on branch `planner/import`, in a separate worktree of the homelab repo. Then adapt it in small commits: pnpm workspace and renames, TypeScript ~6.0, ESLint, Prettier, Playwright as an Nx target, run commands, MCP and docs. The server and MCP keep running from source via `tsx`; only the web has a build.

**Tech Stack:** Nx 23.1, pnpm, TypeScript ~6.0, Vitest ~4.1 (`@nx/vitest`), Playwright, ESLint 9 flat config (typescript-eslint, react-hooks), Hono, Drizzle + better-sqlite3, React 19, Vite 8.

**Spec:** `docs/planner/specs/2026-11-29-move-to-homelab-design.md` (before import: `jira-clone/.10x/specs/…`)

## Global Constraints

- Never modify the user's original homelab checkout (`~/WebstormProjects/turbo/homelab`, branch `infra/deploy-bills-images`, uncommitted work). All work happens in the worktree `~/WebstormProjects/turbo/homelab-planner-import`, on branch `planner/import` from `origin/main` (`cba3689`).
- `jira-clone` is frozen after Task 1. No planner commits land there.
- Never point tests or scripts at `~/.jira-clone/`. Tests use a temp `PLANNER_DATA_DIR`. Don't start the planner on port 4317.
- No behaviour change: same API, UI, MCP tools, port 4317, data dir default `~/.jira-clone/`, SQLite.
- Package names: `@homelab/planner-shared`, `@homelab/planner-server`, `@homelab/planner-web`, `@homelab/planner-mcp`, `@homelab/planner-e2e`.
- Versions: TypeScript ~6.0 (the homelab's), Vitest ~4.1, jsdom ^27, @testing-library/jest-dom ^7 (homelab root). If any planner test can't pass on these, stop and ask the user before touching root versions.
- Unit test counts must stay exactly server 130, shared 3, mcp 7, web 50 (190), with none skipped. e2e must stay at 17 passed.
- Homelab CLAUDE.md rule: prefix Nx with `pnpm`, and never guess Nx CLI flags; check `--help` first.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- **The user's original homelab checkout gets touched** (a stray `cd`, a `pnpm install` at the wrong root, a git command without `-C`). The user expects it byte-for-byte untouched. Task 2 snapshots `git status --porcelain` plus `HEAD`, and Task 9 compares them.
- **Tests silently stop running** after the root `vitest.config.ts` (with `projects`) is replaced by per-project configs. Vitest reports success on 0 matched files. Task 3 asserts each project's exact count.
- **Relative paths break** (`server/src/main.ts` → `../../web/dist`, `MIGRATIONS_DIR` → `../../drizzle`, e2e `PLANNER_WEB_DIR`). Running from the homelab root must still find the web build and migrations. Task 7's e2e (serves the built web, runs migrations on a temp DB) covers it, and Task 8 checks `PLANNER_WEB_DIR`.
- **The MCP server doesn't start from the new `.mcp.json`** (wrong cwd or command). Claude would silently lose the planner tools. Task 8 does a real stdio `initialize` + `tools/list` handshake using the exact `.mcp.json` command.
- **Lint rules regress** in the oxlint → ESLint move (native dialog ban, floating promises). Task 5 runs a probe file that must produce each error.

---

### Task 1: Last commit in `jira-clone` (docs), then freeze

**Files:**
- Commit: `.10x/specs/2026-11-29-move-to-homelab-design.md`, `.10x/plans/2026-11-29-move-to-homelab.md`
- Modify: `.10x/status.md` (add a "Moving to homelab (2026-11-29): repo frozen from here, see plan" line)

- [ ] **Step 1:** Run `npx prettier --check .10x` (ignored, so expect no output errors) and `git status --short` (only those three paths).
- [ ] **Step 2:** Commit `docs: move-to-homelab design + plan; freeze jira-clone`, then `git push`. Record the commit hash; it's the import's source `HEAD`.

### Task 2: Worktree + `nx import`

**Files:** the new worktree only.

**Interfaces:**
- Produces: `apps/planner/{shared,server,web,mcp,e2e}` with history; `$WT=~/WebstormProjects/turbo/homelab-planner-import`.

- [ ] **Step 1: Snapshot the original checkout.** `git -C ~/WebstormProjects/turbo/homelab status --porcelain > $SCRATCH/homelab-status.before` and `git -C … rev-parse HEAD >> …`.
- [ ] **Step 2: Create the worktree.** `git -C ~/WebstormProjects/turbo/homelab fetch origin`, then `git -C ~/WebstormProjects/turbo/homelab worktree add -b planner/import $WT origin/main`. Expected: `$WT` on `planner/import` at `cba3689` (or newer `origin/main`). In `$WT` only: `pnpm install --frozen-lockfile`.
- [ ] **Step 3: Read the flags.** `pnpm nx import --help` in `$WT`. Use the documented options for source repo, ref and destination. Run non-interactively if supported. Decline plugin installs: none are needed, and adding plugins is later tasks' business.
- [ ] **Step 4: Import.** Source `/Users/dswhitely1/Projects/jira-clone` (or its SSH remote), ref `main`, source dir `.`, destination `apps/planner`. Expected: one merge commit; the files under `apps/planner/`.
- [ ] **Step 5: Verify history.** `git -C $WT log --follow --oneline apps/planner/server/src/app.ts | grep de0f286` prints a line. `git -C $WT log --oneline | grep 637209a` prints a line.
- [ ] **Step 6: Relocate with `git mv`** (one commit, `chore(planner): relocate docs, drop superseded repo files`):
  - `apps/planner/.10x/*` → `docs/planner/` (adrs, specs, plans, decisions, reviews, handoff.md, status.md)
  - `apps/planner/docs/runbook.md` → `docs/planner/runbook.md`
  - `git rm`: `apps/planner/{package.json,package-lock.json,.github,.mcp.json,.oxlintrc.json,.prettierrc,.prettierignore,.gitignore,CLAUDE.md,vitest.config.ts,tsconfig.base.json}`. Copy the content needed later first: the CLAUDE.md planner section, the `.gitignore` entries, `tsconfig.base.json` compilerOptions (Task 4), and the root scripts and devDependencies (Task 3).
  - Move `apps/planner/playwright.config.ts` → `apps/planner/e2e/playwright.config.ts`.
  - Verify: `git -C $WT log --follow --oneline docs/planner/adrs/011-realtime-updates.md` shows `637209a`.

### Task 3: pnpm workspace, renames, dependencies, Vitest

**Files:**
- Modify: `pnpm-workspace.yaml` (add `'apps/planner/*'`), `package.json` (root devDeps: `@playwright/test`, `concurrently` if kept), `.gitignore` (add `apps/planner/web/dist-e2e/`, `apps/planner/test-results/`, `apps/planner/playwright-report/`), `pnpm-lock.yaml`
- Modify: `apps/planner/{shared,server,web,mcp}/package.json` (names, deps); every `@planner/` import across `apps/planner/**/src`, `drizzle.config.ts`, `vite.config.ts`, e2e
- Create: `apps/planner/e2e/package.json` (`@homelab/planner-e2e`, private, `"type": "module"`)
- Create: `apps/planner/{server,shared,mcp}/vitest.config.ts` (`environment: 'node'`, `include: ['src/**/*.test.ts']`); keep `web/vite.config.ts`'s `test` block (jsdom, `src/**/*.test.{ts,tsx}`, `setupFiles`)

**Interfaces:**
- Produces: Nx projects `@homelab/planner-{shared,server,web,mcp,e2e}`; inferred `test` targets for the four code projects.

- [ ] **Step 1: Rename and wire.** `grep -rl "@planner/" apps/planner` must return nothing afterwards. Each package.json keeps its `"type": "module"` and scripts. Version ranges: move to the homelab root's ranges for vitest, jsdom, @testing-library/jest-dom, typescript, vite, react, zod. Leave the rest as the planner had them.
- [ ] **Step 2:** `pnpm install` in `$WT`. Expected: success and an updated lockfile. `pnpm nx show projects | grep planner` lists 5 projects.
- [ ] **Step 3: Run the tests and check the counts.** `pnpm nx run-many -t test -p '@homelab/planner-*'`. Expected exact counts: server 130, shared 3, mcp 7, web 50, with `0 skipped`. On a Vitest 4 incompatibility, fix the test setup (not the assertions). If a fix needs a root version bump, stop and ask.
- [ ] **Step 4:** Commit `build(planner): pnpm workspace, @homelab/planner-* names, Vitest via Nx`.

### Task 4: TypeScript ~6.0 + typecheck targets

**Files:**
- Create: `apps/planner/tsconfig.base.json`. Same compilerOptions as the old planner base: `target ES2023`, `module ESNext`, `moduleResolution Bundler`, `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `noEmit`, and so on.
- Modify: `apps/planner/*/tsconfig.json` (`extends: "../tsconfig.base.json"`, unchanged otherwise)
- Modify: `nx.json`: exclude `apps/planner/**` from `@nx/js/typescript` inference (`exclude` option), so it doesn't infer `tsc --build` / build targets for `noEmit` projects.
- Modify: each planner package.json `nx.targets.typecheck` = `tsc -p tsconfig.json` (cwd = project root)
- Create: `docs/planner/adrs/012-homelab-monorepo-toolchain.md` (supersedes ADR-006: TS ~6.0, ESLint instead of oxlint, Vitest 4, pnpm/Nx; why: one toolchain per repo)

- [ ] **Step 1:** `pnpm nx run-many -t typecheck -p '@homelab/planner-*'`. Expected: all 5 pass on TS ~6.0. Fix TS 7-only constructs if any appear. No `@ts-ignore`.
- [ ] **Step 2:** `pnpm nx show project @homelab/planner-server --json | jq '.targets | keys'` includes `test`, `typecheck`, and no inferred `build` from `@nx/js/typescript`. `@homelab/planner-web` has `build` (Vite).
- [ ] **Step 3:** Commit `build(planner): TypeScript ~6.0 with the planner's own base config (ADR-012)`.

### Task 5: ESLint replaces oxlint

**Files:**
- Create: `apps/planner/{shared,server,mcp,e2e}/eslint.config.mjs` (extend the root `eslint.config.mjs`), `apps/planner/web/eslint.config.mjs` (`nx.configs['flat/react']` + root)
- Create (shared fragment): `apps/planner/eslint.planner.mjs`, imported by each project config. It sets type-aware parsing (`parserOptions.projectService: true`) and these rules at `error`:
  - `no-restricted-globals` for `confirm`, `alert`, `prompt`, messages: `Use useConfirm() from web/src/components/dialogs.` / `Use usePrompt() from web/src/components/dialogs.`
  - `no-restricted-properties` for `window.confirm`, `window.alert`, `window.prompt`
  - `@typescript-eslint/no-floating-promises`, `@typescript-eslint/no-misused-promises`, `@typescript-eslint/consistent-type-imports`
  - `@typescript-eslint/no-unused-vars` with `argsIgnorePattern`/`varsIgnorePattern` `^_`
  - `react-hooks/rules-of-hooks` (error), `react-hooks/exhaustive-deps` (warn → fails under `--max-warnings 0`, as before)

**Interfaces:**
- Produces: inferred `lint` targets for all 5 planner projects.

- [ ] **Step 1: Write the probe** `apps/planner/web/src/__lintprobe.ts` with `confirm('a'); alert('b'); prompt('c'); window.confirm('d'); window.alert('e'); window.prompt('f'); Promise.resolve();` (the last one is a floating promise).
- [ ] **Step 2:** `pnpm nx lint @homelab/planner-web`. Expected: FAIL with 6 restricted-global/property errors and 1 `no-floating-promises`. Then delete the probe.
- [ ] **Step 3:** `pnpm nx run-many -t lint -p '@homelab/planner-*'`. Fix real findings in code. Disable a homelab base rule for planner paths only if it conflicts with the planner's established style, with a one-line reason in `eslint.planner.mjs`.
- [ ] **Step 4:** Remove `oxlint`/`oxlint-tsgolint` references. Commit `build(planner): ESLint with the planner's rules (replaces oxlint)`.

### Task 6: Prettier

**Files:**
- Modify: `.prettierignore` (add `apps/planner/web/dist-e2e`, `apps/planner/server/drizzle/meta`, `apps/planner/e2e/test-results`, `apps/planner/e2e/playwright-report`)
- Reformat: `apps/planner/**`, `docs/planner/**`

- [ ] **Step 1:** `pnpm exec nx format:write --projects=` the five planner projects (check `--help` for the flag), then `pnpm exec prettier --write docs/planner`.
- [ ] **Step 2:** `pnpm exec nx format:check --all`. Expected: no files listed. Rerun Task 3 Step 3 and Task 5 Step 3: still green.
- [ ] **Step 3:** Commit `style(planner): format with the homelab Prettier config` (formatting only).

### Task 7: Playwright e2e as an Nx target + CI job

**Files:**
- Modify: `apps/planner/e2e/playwright.config.ts`: `testDir: '.'`.
  - `webServer.command`: `pnpm --filter @homelab/planner-web exec vite build --outDir dist-e2e && pnpm --filter @homelab/planner-server start`
  - `PLANNER_WEB_DIR`: `path.resolve(import.meta.dirname, '../web/dist-e2e')`
  - Keep the temp `PLANNER_DATA_DIR`, `PORT 4318`, `NODE_ENV production`.
- Modify: `apps/planner/e2e/package.json` `nx.targets.e2e` = `playwright test` (cwd = project root); `apps/planner/e2e/tsconfig.json` include updated.
- Modify: `.github/workflows/ci.yml`: add job `planner-e2e`. Same setup steps as `main`, then `pnpm exec playwright install --with-deps chromium`, `pnpm exec nx run @homelab/planner-e2e:e2e` with `CI: 'true'`, and upload `apps/planner/e2e/test-results/` on failure.

- [ ] **Step 1:** `pnpm nx run @homelab/planner-e2e:e2e`. Expected: `17 passed`.
- [ ] **Step 2:** Confirm `apps/planner/web/dist` was not modified by the run (no new mtime) and `dist-e2e` is gitignored (`git status` clean).
- [ ] **Step 3:** Commit `test(planner): Playwright e2e as an Nx target, with a CI job`.

### Task 8: Run commands, MCP, CLAUDE.md, docs

**Files:**
- Modify: root `package.json` scripts:
  - `planner:start`: `pnpm --filter @homelab/planner-web build && pnpm --filter @homelab/planner-server start`
  - `planner:dev`: concurrently server `dev` and web `dev`, as before
  - `planner:backup`: `pnpm --filter @homelab/planner-server backup`
  - `planner:restore`: `pnpm --filter @homelab/planner-server restore`
  - `planner:mcp`: `pnpm -s --filter @homelab/planner-mcp start`
- Create: root `.mcp.json`, `planner` server: `command: "pnpm"`, `args: ["-s", "--filter", "@homelab/planner-mcp", "exec", "tsx", "src/index.ts"]`, `env: { PLANNER_URL: "http://127.0.0.1:4317" }`
- Modify: root `CLAUDE.md`. Append the planner section from the old `jira-clone/CLAUDE.md`, with these changes:
  - gate = `pnpm nx run-many -t lint test typecheck build -p '@homelab/planner-*'` + `pnpm nx run @homelab/planner-e2e:e2e`
  - layout paths under `apps/planner/`, and design docs in `docs/planner/`
  - "ask the user to run `pnpm planner:start`"
- Modify: `apps/planner/README.md`, `docs/planner/runbook.md`, `apps/planner/server/src/main.ts` (restore hint text): `npm run X` → `pnpm planner:X`; `npm install && npm run build && npm start` → `pnpm install && pnpm planner:start`

- [ ] **Step 1: MCP handshake** with the exact `.mcp.json` command from `$WT` root: pipe an `initialize` request and then `tools/list` (JSON-RPC over stdio). Expected: a response listing `today, search_issues, get_issue, list_projects, create_issue, update_issue, move_issue, add_comment`. No planner server needs to be running for `tools/list`.
- [ ] **Step 2:** `grep -rn "npm run\|npm start\|npm install" apps/planner docs/planner/runbook.md apps/planner/README.md` returns nothing outside ADR/spec history (ADRs stay as written).
- [ ] **Step 3:** Commit `docs(planner): run commands, MCP config and CLAUDE.md for the monorepo`.

### Task 9: Full verification, PR, handoff

- [ ] **Step 1: CI equivalent, from a clean install.** In `$WT`: `pnpm install --frozen-lockfile`, `pnpm exec nx format:check --all`, `node infra/verify-ps1-ascii.mjs`, `pnpm exec nx run-many -t lint test build typecheck`, `pnpm nx run @homelab/planner-e2e:e2e`. Expected: all green; counts 130/3/7/50 and 17.
- [ ] **Step 2: Original checkout untouched.** Regenerate the Task 2 Step 1 snapshot into `homelab-status.after`. `diff` the two files: no output.
- [ ] **Step 3: Push and open the PR.** `git -C $WT push -u origin planner/import`. `gh pr create` titled `feat(planner): move the planner into the monorepo (step 1/5)`, with a body summarising the tasks, ADR-012, the verification counts, and the user's smoke checklist. Then `gh pr checks --watch`. Expected: `main` and `planner-e2e` jobs pass. Fix on the branch if not.
- [ ] **Step 4: Hand the user the real-data smoke checklist** (they run it; Claude doesn't):
  1. In `jira-clone`: `npm run backup`, then stop the running planner.
  2. In the worktree (or `homelab` after merge): `pnpm install && pnpm planner:start`.
  3. `curl -s http://127.0.0.1:4317/api/health` → `{"ok":true}`; open the board and check your issues are there; ask Claude to run `today`.
  4. If anything is off: stop it, restart from `jira-clone` (`npm start`). The data is unchanged, since this step adds no migrations.
