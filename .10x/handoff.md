# Handoff

**From:** DevOps + SRE (Phase 6)
**To:** The user (owner and operator) / next feature cycle

v1 of `daily-planner` is shipped and runnable:

```sh
npm install && npm run build && npm start   # http://127.0.0.1:4317
```

- **Runbook:** `docs/runbook.md` (upgrade, rollback, won't start, migration failed, corrupted DB, stale search).
- **Data:** `~/.jira-clone/` (0700). `npm run backup` / `npm run restore -- <file>`.
- **Dashboards / escalation:** none. Local single-user tool; logs at `~/.jira-clone/logs/server.log`.
- **Open follow-ups:** see `status.md`. Any new feature starts a fresh brainstorm → spec → ADR cycle.
