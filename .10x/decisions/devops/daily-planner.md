# DevOps — daily-planner

**Date:** 2026-11-28

## Environment
Local only: one Node 24 process on the user's Mac, `127.0.0.1:4317`, data in `~/.jira-clone/`. No hosting, containers, or IaC; not needed for a single-user local tool (ADR-001).

## CI
- `.github/workflows/ci.yml`: Node 24, `npm ci`, Playwright Chromium, then `npm run check` (typecheck, lint, format, 108 unit/integration, 6 e2e against the production build). Uploads Playwright traces on failure.
- Runs on push to `main` and on PRs once the repo is pushed to GitHub. **Not yet exercised:** the repo has no remote. First push will be its first run.

## Release / deploy
`git pull && npm ci && npm run build`, then restart (Ctrl-C + `npm start`, or `launchctl kickstart -k` with the optional launch agent in the README).

## Safety nets
- Automatic DB backup before any pending migration (keeps 5). Manual `npm run backup` (keeps 20).
- `npm run restore -- <file>`:
  - refuses while the server is running
  - integrity-checks the backup
  - saves the current DB
  - clears stale WAL/SHM
- Startup `PRAGMA quick_check`. A damaged DB fails fast with the restore hint.

## Rollback
Code: `git checkout <previous>` + `npm ci && npm run build`. Data: migrations only go forward, so restore the pre-upgrade backup with `npm run restore`. Full steps in `docs/runbook.md`.
