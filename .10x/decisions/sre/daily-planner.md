# SRE — daily-planner

**Date:** 2026-11-28
**Runbook:** `docs/runbook.md`

## Reliability goals (SLOs for a local single-user tool)
| Objective | Target | How it's met |
|---|---|---|
| **Durability: no data loss** | Zero lost writes from app bugs or upgrades | SQLite WAL, transactional writes (activity in the same transaction), automatic pre-migration backups, manual backups, verified restore |
| Availability while the Mac is on | Starts at login, restarts on crash | Optional launchd agent (`RunAtLoad`, `KeepAlive`) in the README |
| Interactivity | API p95 < 50 ms at personal scale (thousands of issues) | Indexed queries, synchronous SQLite, server-side done-window filtering (QA-1 fix) |

Durability is the primary objective; availability is best-effort.

## Monitoring
- No dashboards or alerting. A local tool has no on-call; the user is the operator. Signals:
  - `GET /api/health` (used by e2e, the restore CLI's "is it running?" check, and optional scripts)
  - `~/.jira-clone/logs/server.log`: unexpected errors with stack traces, startup and migration/backup events; 5 MB rotation × 3
  - Startup integrity check; failures are logged with a restore hint
- The Grafana MCP is available in this environment but not used: no exporter exists, and a localhost single-user app doesn't warrant one.

## Failure modes → runbook entries
- Port in use
- Data dir not writable
- Dependencies or build missing
- Migration failed
- DB corrupted
- Stale FTS index
- Origin/Host rejected

All have concrete steps in `docs/runbook.md`.

## Residual risks
- Backups live on the same disk as the DB. Recommend including `~/.jira-clone/backups/` in Time Machine (documented). A scheduled backup job is suggested, not installed.
- Upgrades restore by snapshot: writes made after the backup are lost on rollback (documented).
