# Principal Architect — today-carry-over

**Date:** 2026-11-28 · **ADR:** 005

- Change confined to `today` service/route, `TodaySchema` (shared), and `TodayPage` (web).
- No schema/migration. Additive API field `carriedOver`.
- Grouping stays in TS after one query (same approach as v1), with the precedence order extended.
