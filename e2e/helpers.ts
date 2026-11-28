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

/** dnd-kit needs real pointer movement past its activation distance. */
export async function dragTo(page: Page, source: Locator, target: Locator) {
  const s = await source.boundingBox();
  const t = await target.boundingBox();
  if (!s || !t) throw new Error('drag: element not visible');
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width / 2 + 10, s.y + s.height / 2 + 10, { steps: 5 });
  await page.mouse.move(t.x + t.width / 2, t.y + Math.min(t.height / 2, 60), { steps: 15 });
  await page.waitForTimeout(100);
  await page.mouse.up();
}

export const column = (page: Page, containerId: string) =>
  page.locator(`[data-container="${containerId}"]`);
