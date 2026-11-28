# ADR-002: SQLite + Drizzle data layer with FTS5 search and pre-migration backups

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** daily-planner
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
Single-user, local, relational data: projects, statuses, issues with a hierarchy, sprints, labels, comments, activity, and saved filters. Needs full-text search, transactional writes, and safe schema evolution without losing the user's data.

## Decision
- **Database:** SQLite through `better-sqlite3` (synchronous, fast, one file) with Drizzle ORM for schema, queries, and generated SQL migrations (`drizzle-kit generate`).
- **Location:** `~/.jira-clone/planner.db`, overridable with `PLANNER_DATA_DIR`.
- **Pragmas:** `journal_mode = WAL`, `foreign_keys = ON`, `busy_timeout = 5000`.
- **Search:** an FTS5 virtual table `issues_fts` (key, title, description, comments_text), kept in sync by SQL triggers on `issues` and `comments`, created in a hand-written migration.
- **Migrations** run automatically on startup. If any are pending, the DB is first copied with SQLite's online backup API to `backups/planner-<ts>.db`; the 5 most recent backups are kept.
- **Tests** use `:memory:` databases with the same migrations.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Postgres (local Docker) | Richer SQL, tsvector search | Extra service to run and back up | Overkill for one user |
| Prisma | Mature, nice DX | Heavier client and engine; weaker raw SQL and FTS5 ergonomics | Drizzle is thinner and SQL-first |
| JSON file store | Zero dependencies | No transactions, indexes, or search | Doesn't meet requirements |

## Consequences
### Positive
- Transactions make activity logging atomic (ADR-004).
- Search needs no extra infrastructure.
- Backup = copy one file.

### Negative
- FTS triggers live in raw SQL outside Drizzle's schema model.
- Synchronous driver blocks the event loop; acceptable at single-user scale.

### Risks
- A migration bug corrupts data. Mitigation: automatic pre-migration backup, and migrations tested against a seeded DB.
- FTS drift. Mitigation: triggers plus a `rebuild` command (`INSERT INTO issues_fts(issues_fts) VALUES('rebuild')`).

## Dependencies
- Depends on ADR-001.
