import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

let counter = 0;
/** Unique 2–10 letter project key per test (letters only). */
export function uniqueKey(prefix: string): string {
  counter += 1;
  const n = (Date.now() % 100000) * 10 + counter;
  const letters = n
    .toString(26)
    .replace(/[0-9]/g, (d) => String.fromCharCode(97 + Number(d) + 16))
    .toUpperCase()
    .replace(/[^A-Z]/g, 'Q');
  return (prefix + letters).slice(0, 10);
}

export async function apiProject(request: APIRequestContext, key: string, name = key) {
  const res = await request.post('/api/projects', { data: { key, name } });
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as { id: number; key: string };
}

export async function apiIssue(request: APIRequestContext, data: Record<string, unknown>) {
  const res = await request.post('/api/issues', { data });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()) as { id: number; key: string; statusId: number };
}

/**
 * dnd-kit only activates on real pointer movement past its activation distance.
 *
 * After a drop, dnd-kit swallows *every* click on the page for 50 ms (a capture-phase
 * listener on document, removed via `setTimeout(…, 50)` in @dnd-kit/core's
 * AbstractPointerSensor.detach). A test that clicks straight after a drop can lose
 * that click, which made CI flaky. So this waits for the persisted move to respond,
 * then past that window.
 */
export async function dragTo(
  page: Page,
  source: Locator,
  target: Locator,
  { expectMove = true }: { expectMove?: boolean } = {},
) {
  await target.scrollIntoViewIfNeeded();
  const s = await source.boundingBox();
  const t = await target.boundingBox();
  const vp = page.viewportSize();
  if (!s || !t || !vp) throw new Error('dragTo: source or target not rendered');
  const inView = (b: { y: number; height: number }) =>
    b.y >= 0 && b.y + Math.min(b.height, 60) <= vp.height;
  if (!inView(s) || !inView(t)) {
    throw new Error(
      'dragTo: source and target must both fit in the viewport (test setup left too much on the page?)',
    );
  }
  const moved = expectMove
    ? page.waitForResponse(
        (r) => /\/api\/issues\/\d+\/move$/.test(r.url()) && r.request().method() === 'POST',
      )
    : null;
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width / 2 + 10, s.y + s.height / 2 + 10, { steps: 5 });
  await page.mouse.move(t.x + t.width / 2, t.y + Math.min(t.height / 2, 60), { steps: 15 });
  await page.waitForTimeout(100);
  await page.mouse.up();
  await moved;
  await page.waitForTimeout(100); // > dnd-kit's 50 ms post-drop click suppression
}

export const column = (page: Page, containerId: string) =>
  page.locator(`[data-container="${containerId}"]`);
