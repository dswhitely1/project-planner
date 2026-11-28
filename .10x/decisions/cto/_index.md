# CTO — Decisions Index

## Cross-cutting principles
- Single user, local-first: one Node process on 127.0.0.1, data in `~/.jira-clone/`.
- TypeScript end to end; boring, well-supported libraries.
- Binding out-of-scope list; new features go back through brainstorming.

## Active features
- [daily-planner](daily-planner.md): Build (not buy) verdict; TS + Hono + SQLite stack
