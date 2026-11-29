# In-app confirmation and prompt dialogs — short design

**Date:** 2026-11-28 · **Size:** small change · **Status:** approved by the user

## Intent

Native browser `confirm()` / `prompt()` popups look foreign, can't be styled or themed (dark mode), and
interrupt automation (a pending native dialog blocks Playwright and browser tooling). Replace every one
with in-app dialogs that match the rest of the planner.

## Current state

Seven native dialogs in `web/src`:

| Kind      | Where                                                                 | Text                                                     |
| --------- | --------------------------------------------------------------------- | -------------------------------------------------------- |
| confirm   | `features/issue/IssuePanel.tsx:335`                                   | Delete issue (epic vs. subtask/comment consequence text) |
| confirm   | `features/issue/IssuePanel.tsx:495`                                   | Delete comment                                           |
| confirm   | `features/backlog/BacklogPage.tsx:121`                                | Delete sprint (issues return to backlog)                 |
| confirm   | `features/settings/ProjectSettingsPage.tsx:321`                       | Delete label (removed from all issues)                   |
| confirm   | `features/search/SearchPage.tsx:153`                                  | Delete saved filter                                      |
| prompt    | `features/search/SearchPage.tsx:168`                                  | Name a new saved filter                                  |
| prompt    | `features/search/SearchPage.tsx:131`                                  | Rename a saved filter                                    |

An in-app `Modal` already exists (`web/src/components/Modal.tsx`, native `<dialog>` + `showModal()`,
Esc/backdrop close, used by Create issue / New project). Three e2e journeys in `e2e/journeys.spec.ts`
answer native dialogs via `page.once('dialog', …)` (saved filter, delete comment, delete issue).

## Goals

- No `window.confirm` / `alert` / `prompt` anywhere in the web app, enforced by lint.
- One shared, promise-based API so call sites stay one-liners.
- Safe deletes: destructive actions are visually marked and never trigger on a stray Enter.
- Accessible: real `dialog` role with an accessible name, focus trapped, focus restored on close.

## Non-goals

- Undo / soft-delete (needs server-side restore; separate feature if wanted).
- Toast/notification system.
- Changing which actions require confirmation.

## Approaches

1. **Promise-based `useConfirm()` / `usePrompt()` backed by one provider (chosen).** A `DialogProvider`
   at the app root renders a single `Modal`; hooks return `confirm(opts): Promise<boolean>` and
   `prompt(opts): Promise<string | null>`. Call sites become `if (await confirm({...})) remove.mutate()`.
   Minimal churn, one place to get a11y right.
2. **Per-call-site `<ConfirmDialog open …>` components.** Declarative, but each of 7 sites needs its own
   open/pending state and wiring — repetitive and easy to get inconsistent.
3. **Undo toasts instead of confirmations.** Nicer UX for deletes, but requires restore support in the
   server; out of scope.

## Design

- `web/src/components/dialogs/` — `DialogProvider`, `useConfirm`, `usePrompt`, `ConfirmDialog`,
  `PromptDialog`, all rendering through the existing `Modal`.
- `confirm({ title, message?, confirmLabel = 'OK', cancelLabel = 'Cancel', danger? })`.
  - `danger` → red confirm button (`btn-danger`), **initial focus on Cancel**.
  - Non-danger → initial focus on the confirm button; Enter confirms.
- `prompt({ title, label, initialValue?, confirmLabel = 'Save', placeholder? })` → trimmed string or
  `null`. Input autofocused with text selected; Enter submits; confirm disabled while empty.
- Esc, backdrop click, and Cancel resolve `false` / `null`. Focus returns to the triggering element.
- One dialog at a time: a second request while one is open queues (simple FIFO) — not expected in
  practice, but keeps promises from leaking.
- Dialog title is the accessible name (e2e targets `getByRole('dialog', { name: 'Delete PLAN-1?' })`).
- Call-site copy keeps today's consequence text (e.g. "Its subtasks and comments will be deleted too.").
- Lint: `no-restricted-globals` (and `no-restricted-properties` for `window.*`) for `confirm`, `alert`,
  `prompt` in `.oxlintrc.json`.

## Testing

- Vitest + Testing Library for the provider/hooks: resolve true/false/null, Esc/backdrop cancel,
  danger initial focus, prompt trimming/empty-disable, focus restore.
- e2e: replace the three `page.once('dialog', …)` handlers with clicks in the in-app dialog; add a
  cancel path (cancelled delete leaves the issue in place) and a sprint or label delete.
- Gate: `npm run check` passes.

## Left to the builder

Exact copy for titles/buttons, styling details, whether the queue is needed vs. rejecting a second
request, file split inside `components/dialogs/`.
