# Product Manager — daily-planner

**Date:** 2026-11-28

## User
A single person (the owner) who juggles several projects and plans each week and day. Desktop browser, keyboard-heavy.

## Scope (all in v1, built in dependency order)
1. Projects + per-project status columns (todo / in_progress / done categories)
2. Issues: keys, types (epic/story/task/bug/subtask), priority, labels, due date, **planned date**, estimate, markdown description
3. Kanban board with drag-and-drop
4. Today view with quick-add
5. Global (cross-project) sprints + backlog planning
6. Epics + subtasks hierarchy
7. Comments + automatic activity log
8. Full-text search + saved filters
9. Keyboard shortcuts

Out of scope: auth, multi-user, notifications, attachments, time tracking, reports/burndown, mobile layout, Jira import.

## User stories (acceptance criteria abbreviated)
- **US1:** As the user, I create a project with a key (e.g. HOME), and its issues get keys HOME-1, HOME-2, … that are never reused.
- **US2:** I customize a project's board columns and map each to a category.
- **US3:** I drag a card between columns or reorder it, and the change persists. If the server rejects it, the card snaps back with an error toast.
- **US4:** I open Today and see Overdue, Planned today, and In progress. I quick-add an item for today, mark items done, or push them to tomorrow.
- **US5:** I plan a sprint by dragging backlog issues into it. I start it, and when I close it I choose where unfinished work goes.
- **US6:** I group issues under epics and break issues into subtasks. Subtasks follow their parent between sprints.
- **US7:** I comment on issues and see a timeline of every change.
- **US8:** I search all text, filter by structured criteria, and save filters to the navigation.
- **US9:** I do everything common from the keyboard (`c`, `/`, `g t`, `j`/`k`, `.`, `?`).

## Success criteria
- Capturing an issue takes under 5 seconds (`c` or Today quick-add).
- The user plans each day from the Today view, which needs no configuration.
- No data loss across restarts, upgrades, or `git clean`.
- `npm run check` passes.
