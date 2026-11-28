# Post-incident note: every DELETE returned 415

**Date:** 2026-11-28 · **Severity:** High (user-facing: all deletes broken) · **Status:** Fixed

## Impact
Every bodiless `DELETE` from the app (issue, comment, status, label, sprint, saved filter) failed with `415 unsupported_media_type`. It shipped in commit eb90890 (Phase 5 security fixes) and was fixed in the commit that adds this note. The app had not been used for real yet, so no data was affected.

## Cause
To make an in-process unit test pass, the guard started treating a request as having a body when it had no `Content-Length` and `c.req.raw.body !== null`. Under Hono's `app.request()` a bodiless DELETE has a null body. Under `@hono/node-server`, the real server, it gets a non-null stream. So every real DELETE looked like a body without JSON content-type.

## Why tests missed it
- Server tests run in-process (`app.request`), where the body semantics differ from the Node adapter.
- No e2e journey deleted anything through the UI, and no e2e test hit bodiless DELETE/POST on the real server.

## How it was found
Investigating a flaky CI run: a test's sprint-cleanup DELETEs were silently failing, so planned sprints piled up.

## Fix
Body presence is now determined per RFC 9112 §6.3: `Content-Length` > 0 or `Transfer-Encoding` present. CSRF protection is unchanged: browsers always send one of those for a body, so text/plain and form posts still get 415 (covered by `e2e/api.spec.ts`).

## Prevention
- `e2e/api.spec.ts`: contract checks against the **real server** (bodiless DELETE/POST succeed; non-JSON bodies are still rejected). Verified that it fails on the buggy guard (expected 204, got 415).
- Journey 6: delete a comment and an issue through the UI.
- Lesson: transport-level behavior (headers, bodies) must be tested against the real server, not only via `app.request`.

## Related: the flaky CI test (journey 3)
- **Root cause:** dnd-kit suppresses all clicks for 50 ms after a drop (a capture `click` listener removed by `setTimeout(…, 50)` in `AbstractPointerSensor.detach`). The test clicked "Start sprint" inside that window. Proven with a probe test (5/5 clicks swallowed).
- **Fix:** `dragTo` waits for the move response and past the 50 ms window, scrolls the target into view, and fails loudly if the target is off-screen. Journey 3 clears leftover planned sprints.
- **Verified:** 80/80 passes across `--repeat-each 8`.
- Not a user-facing bug: a human can't drop and click a different control within 50 ms.
