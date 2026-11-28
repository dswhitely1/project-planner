# Handoff

**From:** QA + Security (Phase 5)
**To:** DevOps + SRE (Phase 6)

Release ready. `npm run check` is green (105 + 6 e2e). QA and Security both PASS with no open findings (see `reviews/`).

**Deployment target:** the user's Mac, one local Node process (`npm start`, 127.0.0.1:4317), data in `~/.jira-clone/`. CI is in `.github/workflows/ci.yml` (it runs when the repo is pushed to GitHub).

**DevOps:** document install/upgrade/rollback for a local app (git pull, npm ci, build, restart; pre-migration backups exist), and the optional launchd agent.

**SRE:** define what "reliable" means for a local tool (data durability first), what's logged, how to restore a backup, and runbooks for "won't start", "port in use", "migration failed", and "DB corrupted".
