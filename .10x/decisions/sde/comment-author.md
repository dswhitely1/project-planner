# SDE — comment-author

**Date:** 2026-11-28 · **ADR:** 010

## Built
- Migration `0003_comment_author.sql`: `comments.author text DEFAULT 'user' NOT NULL`.
- Migration `0004_backfill_claude_comments.sql`: comments starting with exactly `**[Claude]** ` get `author='claude'` and the prefix stripped (FTS synced by trigger).
- `comments.create` stamps `currentActor()`; edits keep the author (the edit's activity row records the editor).
- Shared `Comment.author`.
- MCP `add_comment` no longer adds the prefix; `get_issue` shows `[author]` per comment.
- Web: `components/ActorBadge.tsx` (shared by history and comments); a badge on each comment.

## Verification
- Server (3): author from the request actor or default; edit keeps the author while history records the editor; backfill attributes, strips, leaves mid-text mentions alone, and FTS follows.
- MCP: comment shows `[claude]:` and no prefix.
- E2E 7: Claude's comment shows Claude; a comment typed in the UI shows You.
- **Upgrade of a real pre-change DB:** backup written; the prefixed comment became `claude` with a clean body; migrations 3 → 5; search still finds it.
- `npm run check`: PASS (129 unit/integration, 12 e2e).
