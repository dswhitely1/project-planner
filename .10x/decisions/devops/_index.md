# DevOps — Decisions Index

## Cross-cutting principles
- Local-only deployment; `npm run check` is the CI gate.
- Every schema change is protected by an automatic pre-migration backup; rollback = code checkout + `npm run restore`.

## Active features
- [daily-planner](daily-planner.md): CI, release, safety nets, rollback
