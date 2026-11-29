# DBA — daily-planner

**Date:** 2026-11-28

## Schema (migrations `server/drizzle/0000_init.sql`, `0001_fts_and_label_ci.sql`)
- Tables: projects, statuses, sprints, issues, labels, issue_labels, comments, activity, saved_filters, plus `issues_fts` (FTS5, `unicode61 remove_diacritics 2`).
- FKs (with `PRAGMA foreign_keys = ON`):
  - Deleting a project cascades (but projects are only archived in practice).
  - `issues.status_id` is RESTRICT; the service handles reassignment.
  - `issues.parent_id` is SET NULL; subtasks are deleted explicitly by the service first.
  - `issues.sprint_id` is SET NULL.
  - comments, activity, and issue_labels cascade.
- Uniques:
  - `projects.key`
  - `issues.key`
  - `(issues.project_id, seq)`
  - `lower(labels.name)` (expression index)
- Indexes:
  - `issues(project_id, status_id, rank)`, `issues(sprint_id, rank)`, `issues(planned_date)`, `issues(due_date)`, `issues(parent_id)`
  - `statuses(project_id, position)`, `activity(issue_id, created_at)`, `comments(issue_id, created_at)`, `issue_labels(label_id)`

## Notes
- **Issue keys:** `projects.next_issue_seq` is read and incremented inside the insert transaction (better-sqlite3 serializes writes), so keys are never reused.
- **FTS sync:** triggers on issue insert, delete, and title/description/key update. Comment triggers recompute the concatenated `comments_text` for the issue. Rebuild with `INSERT INTO issues_fts(issues_fts) VALUES('rebuild')` (content is stored, not external-content, so rebuild only re-indexes; a full resync would re-run the insert triggers' logic).
- **Ranking:** `rank` TEXT uses BINARY collation, which matches fractional-indexing's ASCII ordering.
- **Dates:** `YYYY-MM-DD` text compares lexicographically = chronologically.
- **Migrations:** run at startup. If the DB file already existed and migrations are pending, an online backup is taken first (keeps 5). Tested in `db/client.test.ts`.
- **Future migrations:** generate with `npm run db:generate -w server`. SQLite ALTER limits mean Drizzle may rebuild tables, so always review the generated SQL. FTS triggers are hand-written in `0001`.

## Migration 0002 (2026-11-28, ADR-009)
`activity.actor TEXT NOT NULL DEFAULT 'user'`: additive, backfills existing rows as `user`. Verified on a pre-existing DB: backup written, rows preserved, migration count 2 → 3.

## Migrations 0003–0004 (2026-11-28, ADR-010)
`comments.author TEXT NOT NULL DEFAULT 'user'`, then a backfill for `**[Claude]** `-prefixed bodies (author=claude, prefix stripped; FTS trigger syncs). Verified on a pre-change DB: backup, rows correct, migrations 3 → 5.
