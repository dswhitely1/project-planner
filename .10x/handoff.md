# Handoff

**From:** SDE + DBA (Phase 4)
**To:** QA + Security (Phase 5)

Everything in the spec is built (T1–T18). `npm run check` passes. Deviations and tech debt: `decisions/sde/daily-planner.md`. Schema notes: `decisions/dba/daily-planner.md`.

**QA, focus on:**
- Hierarchy and sprint rules under type/parent changes.
- Status delete-with-reassign.
- Today date boundaries.
- Board/backlog DnD ordering with filters active.
- Saved filter round-trip.
- Search query escaping.

**Security, focus on:**
- No auth by design: review the localhost guards in `server/src/lib/guards.ts` (DNS rebinding, cross-site writes, content-type).
- Markdown XSS (`web/src/components/Markdown.tsx`).
- FTS query injection (`toFtsQuery`).
- Raw SQL in the criteria builder.
- Data-dir permissions; dependency audit.
