# DBA — Decisions Index

## Cross-cutting principles
- SQLite WAL + foreign_keys ON + busy_timeout 5000.
- Calendar dates as `YYYY-MM-DD` text; timestamps as UTC ISO text.
- Hand-written SQL migrations for FTS/triggers/expression indexes; always review generated SQL.

## Active features
- [daily-planner](daily-planner.md): schema, FKs, indexes, FTS sync, migration notes
