# ADR-010: Comment author

**Status:** Accepted
**Date:** 2026-11-28
**Feature:** comment-author
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
ADR-009 attributes activity rows to an actor. Comments still have no author; Claude's comments rely on a `**[Claude]** ` body prefix (ADR-008). The user asked for an author on comments too.

## Decision
- **Schema:** `comments.author TEXT NOT NULL DEFAULT 'user'` (migration 0003).
- **Set on create** from `currentActor()` (ADR-009's request context). **Edits keep the original author**; the `comment_edited` activity row records who edited.
- **Backfill** (migration 0004): comments whose body starts with `**[Claude]** ` get `author = 'claude'` and the prefix stripped. FTS stays in sync via the existing `comments_fts_au` trigger.
- **MCP:** stops adding the prefix. This supersedes ADR-008's "comments are prefixed" attribution. `get_issue` shows `[author]` per comment.
- **API:** `Comment.author: string`. **UI:** You/Claude badge on each comment.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Keep the prefix, no column | No migration | Not structured; can't filter; inconsistent with activity | User asked for an author field |
| Derive author from the `commented` activity row | No schema change | Join on every read; fragile (activity rows have no comment id) | A column is simpler and exact |
| Editing reassigns author to the editor | Simple | Misattributes the original text | History already records the editor |
| Keep the prefix in old bodies | No data change | Old and new Claude comments look different | One-time cleanup is cheap and safe |

## Consequences
- **Positive:** comments are consistently attributed in the UI, the API and MCP.
- **Negative:** the backfill rewrites matching bodies. A user comment that literally begins with `**[Claude]** ` would be reattributed (negligible risk). The pre-migration backup applies.

## Dependencies
Extends ADR-009; amends ADR-008's attribution note.
