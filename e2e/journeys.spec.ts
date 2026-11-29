import { expect, test } from '@playwright/test';
import { apiIssue, apiProject, column, dragTo, uniqueKey } from './helpers';

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('1. create a project and an issue through the UI', async ({ page }) => {
  const key = uniqueKey('NP');
  await page.goto('/today');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await dialog.getByLabel('Name').fill(`Project ${key}`);
  await dialog.locator('input.font-mono').fill(key);
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: `Project ${key} board` })).toBeVisible();

  await page.keyboard.press('c');
  const create = page.getByRole('dialog', { name: 'Create issue' });
  await create.getByLabel('Title').fill('Write the first issue');
  await create.getByLabel('Priority').selectOption('high');
  await create.getByRole('button', { name: 'Create', exact: true }).click();

  const panel = page.getByRole('complementary', { name: 'Issue details' });
  await expect(panel.getByText(`${key}-1`)).toBeVisible();
  await expect(panel.getByLabel('Title')).toHaveValue('Write the first issue');
  await expect(
    page.locator('[data-container]').first().getByText('Write the first issue'),
  ).toBeVisible();
});

test('2. drag a card across board columns (persists after reload)', async ({ page, request }) => {
  const key = uniqueKey('DR');
  const p = await apiProject(request, key);
  const statuses = (await (await request.get(`/api/projects/${p.id}/statuses`)).json()) as {
    id: number;
  }[];
  await apiIssue(request, { projectId: p.id, title: 'Drag me' });
  await page.goto(`/p/${key}`);
  const card = page.locator('[data-issue-id]', { hasText: 'Drag me' });
  const doneCol = column(page, `all:${statuses[2]!.id}`);
  await dragTo(page, card, doneCol);
  await expect(doneCol.getByText('Drag me')).toBeVisible();
  await page.reload();
  await expect(column(page, `all:${statuses[2]!.id}`).getByText('Drag me')).toBeVisible();
});

test('2b. a rejected move rolls back with an error toast', async ({ page, request }) => {
  const key = uniqueKey('RB');
  const p = await apiProject(request, key);
  const statuses = (await (await request.get(`/api/projects/${p.id}/statuses`)).json()) as {
    id: number;
  }[];
  await apiIssue(request, { projectId: p.id, title: 'Stay put' });
  await page.route('**/api/issues/*/move', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'nope', message: 'Move rejected' } }),
    }),
  );
  await page.goto(`/p/${key}`);
  await dragTo(
    page,
    page.locator('[data-issue-id]', { hasText: 'Stay put' }),
    column(page, `all:${statuses[2]!.id}`),
  );
  await expect(page.getByText('Move rejected')).toBeVisible();
  await expect(column(page, `all:${statuses[0]!.id}`).getByText('Stay put')).toBeVisible();
  await expect(column(page, `all:${statuses[2]!.id}`).getByText('Stay put')).toHaveCount(0);
});

test('3. plan, start, and complete a sprint, moving unfinished work', async ({ page, request }) => {
  const key = uniqueKey('SP');
  const p = await apiProject(request, key);
  await apiIssue(request, { projectId: p.id, title: `${key} unfinished`, estimate: 3 });
  // Start from a clean sprint state: earlier tests, CI retries and --repeat-each
  // share one server, and leftover planned sprints push drop targets off-screen.
  for (const s of (await (await request.get('/api/sprints')).json()) as {
    id: number;
    state: string;
  }[]) {
    if (s.state === 'active')
      await request.post(`/api/sprints/${s.id}/close`, { data: { moveTo: null } });
    if (s.state === 'planned') await request.delete(`/api/sprints/${s.id}`);
  }
  await page.goto('/backlog');
  await page.getByLabel('Project filter').selectOption({ label: key });

  for (const name of [`${key} one`, `${key} two`]) {
    await page.getByRole('button', { name: '+ Create sprint' }).click();
    const d = page.getByRole('dialog', { name: 'Create sprint' });
    await d.getByLabel('Name').fill(name);
    await d.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  }
  const sprints = (await (await request.get('/api/sprints')).json()) as {
    id: number;
    name: string;
  }[];
  const one = sprints.find((s) => s.name === `${key} one`)!;
  const two = sprints.find((s) => s.name === `${key} two`)!;

  await dragTo(
    page,
    page.locator('[data-issue-id]', { hasText: `${key} unfinished` }),
    column(page, `sprint:${one.id}`),
  );
  await expect(column(page, `sprint:${one.id}`).getByText(`${key} unfinished`)).toBeVisible();
  await expect(column(page, `sprint:${one.id}`).getByText('3 pts')).toBeVisible();

  await column(page, `sprint:${one.id}`).getByRole('button', { name: 'Start sprint' }).click();
  await expect(column(page, `sprint:${one.id}`).getByText('ACTIVE')).toBeVisible();

  await page.goto('/sprint');
  await expect(page.getByRole('heading', { name: `${key} one` })).toBeVisible();
  await expect(page.getByText(`${key} unfinished`)).toBeVisible();

  await page.goto('/backlog');
  await page.getByRole('button', { name: 'Complete sprint' }).click();
  const d = page.getByRole('dialog', { name: `Complete ${key} one` });
  await d.getByLabel('Move unfinished to').selectOption({ label: `${key} two` });
  await d.getByRole('button', { name: 'Complete sprint' }).click();
  await expect(page.getByText(/moved 1 unfinished/)).toBeVisible();
  await page.getByLabel('Project filter').selectOption({ label: key });
  await expect(column(page, `sprint:${two.id}`).getByText(`${key} unfinished`)).toBeVisible();
});

test('4. quick-add on Today, then mark it done', async ({ page, request }) => {
  const key = uniqueKey('TD');
  await apiProject(request, key);
  await page.goto('/today');
  await page.getByLabel('Quick-add project').selectOption({ label: key });
  await page.getByLabel('Quick add').fill(`${key} water the plants`);
  await page.keyboard.press('Enter');
  const planned = page.getByRole('region', { name: 'Planned for today' });
  await expect(planned.getByText(`${key} water the plants`)).toBeVisible();

  // Keyboard: select it and mark done with "."
  await page.getByLabel('Quick add').blur();
  const row = planned.locator('[data-issue-id]', { hasText: `${key} water the plants` });
  for (let i = 0; i < 50 && !(await row.evaluate((el) => el.className.includes('ring-1'))); i++) {
    await page.keyboard.press('j');
  }
  await page.keyboard.press('.');
  await expect(planned.getByText(`${key} water the plants`)).toHaveCount(0);
  const issues = (await (await request.get(`/api/search?q=${key}`)).json()) as {
    completedAt: string | null;
    plannedDate: string;
  }[];
  expect(issues[0]!.completedAt).not.toBeNull();
  expect(issues[0]!.plannedDate).toBe(todayLocal());
});

test('5. search and save a filter', async ({ page, request }) => {
  const key = uniqueKey('SR');
  const p = await apiProject(request, key);
  await apiIssue(request, { projectId: p.id, title: 'Fix the squeaky hinge', type: 'bug' });
  await apiIssue(request, { projectId: p.id, title: 'Squeaky wheel story', type: 'story' });
  await page.goto('/today');
  await page.keyboard.press('/');
  await expect(page).toHaveURL(/\/search/);
  await page.getByLabel('Search text').fill('squeak');
  await page.getByRole('button', { name: key, exact: true }).click();
  await expect(page.getByText('2 results')).toBeVisible();
  await page.getByRole('button', { name: 'bug', exact: true }).click();
  await expect(page.getByText('1 result')).toBeVisible();
  await expect(page.getByText('Fix the squeaky hinge')).toBeVisible();

  // In-app prompt (PLAN-5): a native dialog would fail this test instead.
  page.on('dialog', (d) => {
    throw new Error(`unexpected native ${d.type()} dialog: ${d.message()}`);
  });
  await page.getByRole('button', { name: 'Save as filter' }).click();
  const nameDialog = page.getByRole('dialog', { name: 'Name this filter' });
  await expect(nameDialog.getByRole('button', { name: 'Save' })).toBeDisabled();
  await nameDialog.getByLabel('Name').fill(`${key} squeaky`);
  await page.keyboard.press('Enter');
  await expect(nameDialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: `${key} squeaky` })).toBeVisible();

  // Rename: pre-filled with the current name; Esc cancels without renaming.
  await page.getByRole('button', { name: 'Rename' }).click();
  const renameDialog = page.getByRole('dialog', { name: 'Rename filter' });
  await expect(renameDialog.getByLabel('Name')).toHaveValue(`${key} squeaky`);
  await page.keyboard.press('Escape');
  await expect(renameDialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Rename' }).click();
  await renameDialog.getByLabel('Name').fill(`${key} squeaky bugs`);
  await renameDialog.getByRole('button', { name: 'Save' }).click();
  const navLink = page.getByRole('link', { name: `${key} squeaky bugs` });
  await expect(navLink).toBeVisible();

  await page.goto('/today');
  await navLink.click();
  await expect(page.getByRole('heading', { name: `${key} squeaky bugs` })).toBeVisible();
  await expect(page.getByLabel('Search text')).toHaveValue('squeak');
  await expect(page.getByText('1 result')).toBeVisible();
});

test('4b. unfinished work planned for earlier days carries over to Today (ADR-005)', async ({
  page,
  request,
}) => {
  const key = uniqueKey('CO');
  const p = await apiProject(request, key);
  const d = new Date();
  d.setDate(d.getDate() - 2);
  const twoDaysAgo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await apiIssue(request, { projectId: p.id, title: `${key} slipped A`, plannedDate: twoDaysAgo });
  await apiIssue(request, { projectId: p.id, title: `${key} slipped B`, plannedDate: twoDaysAgo });
  await apiIssue(request, { projectId: p.id, title: `${key} slipped C`, plannedDate: twoDaysAgo });

  await page.goto('/today');
  const carried = page.getByRole('region', { name: 'Carried over' });
  const planned = page.getByRole('region', { name: 'Planned for today' });
  await expect(carried.getByText(`${key} slipped A`)).toBeVisible();

  // Per-row "Do today" (revealed on hover).
  const rowA = carried.locator('[data-issue-id]', { hasText: `${key} slipped A` });
  await rowA.hover();
  await rowA.getByRole('button', { name: 'Do today' }).click();
  await expect(planned.getByText(`${key} slipped A`)).toBeVisible();

  // Section action moves the rest (other tests' leftovers may be carried too).
  await carried.getByRole('button', { name: 'Move all to today' }).click();
  await expect(planned.getByText(`${key} slipped B`)).toBeVisible();
  await expect(planned.getByText(`${key} slipped C`)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Carried over' })).toHaveCount(0);
});

test('6. delete an issue and a comment from the issue panel', async ({ page, request }) => {
  const key = uniqueKey('DL');
  const p = await apiProject(request, key);
  const issue = await apiIssue(request, { projectId: p.id, title: `${key} doomed` });
  await request.post(`/api/issues/${issue.id}/comments`, { data: { body: 'a comment' } });

  await page.goto(`/p/${key}?issue=${issue.key}`);
  const panel = page.getByRole('complementary', { name: 'Issue details' });
  await expect(panel.getByText('a comment', { exact: true })).toBeVisible();

  // In-app confirm (PLAN-4): a pending native dialog would fail this test instead.
  page.on('dialog', (d) => {
    throw new Error(`unexpected native ${d.type()} dialog: ${d.message()}`);
  });

  await panel.getByRole('button', { name: 'Delete', exact: true }).click();
  let confirm = page.getByRole('dialog', { name: 'Delete comment?' });
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(panel.getByText('a comment', { exact: true })).toHaveCount(0);

  // Cancel (via Esc) keeps the issue.
  await panel.getByRole('button', { name: 'Delete issue' }).click();
  confirm = page.getByRole('dialog', { name: `Delete ${issue.key}?` });
  await expect(confirm).toContainText('Its subtasks and comments will be deleted too.');
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(panel).toBeVisible();

  await panel.getByRole('button', { name: 'Delete issue' }).click();
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('complementary', { name: 'Issue details' })).toHaveCount(0);
  await expect(page.locator('[data-issue-id]', { hasText: `${key} doomed` })).toHaveCount(0);
  expect((await request.get(`/api/issues/${issue.key}`)).status()).toBe(404);
});

test('4c. upcoming work for the next 7 days, grouped by day (ADR-007)', async ({
  page,
  request,
}) => {
  const key = uniqueKey('UP');
  const p = await apiProject(request, key);
  const day = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  await apiIssue(request, { projectId: p.id, title: `${key} due tomorrow`, dueDate: day(1) });
  await apiIssue(request, {
    projectId: p.id,
    title: `${key} planned in 3 due in 5`,
    plannedDate: day(3),
    dueDate: day(5),
  });
  await apiIssue(request, { projectId: p.id, title: `${key} too far`, dueDate: day(8) });

  await page.goto('/today');
  const upcoming = page.getByRole('region', { name: 'Upcoming' });
  const tomorrow = upcoming.getByRole('group', { name: 'Tomorrow' });
  await expect(tomorrow.getByText(`${key} due tomorrow`)).toBeVisible();
  const row = upcoming.locator('[data-issue-id]', { hasText: `${key} planned in 3 due in 5` });
  await expect(row.getByText(/^due /)).toBeVisible(); // due date shown, on a later day
  await expect(upcoming.getByText(`${key} too far`)).toHaveCount(0);

  // Pull it forward into today.
  await row.hover();
  await row.getByRole('button', { name: 'Do today' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Planned for today' })
      .getByText(`${key} planned in 3 due in 5`),
  ).toBeVisible();
  await expect(upcoming.getByText(`${key} planned in 3 due in 5`)).toHaveCount(0);
});

test('7. history shows who made each change (ADR-009)', async ({ page, request }) => {
  const key = uniqueKey('AC');
  const p = await apiProject(request, key);
  const issue = await apiIssue(request, { projectId: p.id, title: `${key} attributed` });
  // A change made through the API as Claude (as the MCP server does).
  const res = await request.patch(`/api/issues/${issue.id}`, {
    headers: { 'x-planner-actor': 'claude' },
    data: { priority: 'high' },
  });
  expect(res.status()).toBe(200);

  await page.goto(`/p/${key}?issue=${issue.key}`);
  const panel = page.getByRole('complementary', { name: 'Issue details' });
  // Change one field in the UI as the user.
  await panel.getByLabel('Due').fill('2030-01-15');
  const history = panel.getByRole('listitem');
  await expect(history.filter({ hasText: 'Changed priority: medium → high' })).toContainText(
    'Claude',
  );
  await expect(history.filter({ hasText: 'Changed due date' })).toContainText('You');
  await expect(history.filter({ hasText: 'Created the issue' })).toContainText('You');

  // Comments show their author too (ADR-010).
  await request.post(`/api/issues/${issue.id}/comments`, {
    headers: { 'x-planner-actor': 'claude' },
    data: { body: 'Done by Claude' },
  });
  await page.reload();
  const comment = panel.locator('div.rounded.border', { hasText: 'Done by Claude' });
  await expect(comment).toContainText('Claude');
  await panel.getByLabel('New comment').fill('Thanks!');
  await panel.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(panel.locator('div.rounded.border', { hasText: 'Thanks!' })).toContainText('You');
});

test('8. deleting a sprint, a label and a saved filter asks in-app first (PLAN-4)', async ({
  page,
  request,
}) => {
  page.on('dialog', (d) => {
    throw new Error(`unexpected native ${d.type()} dialog: ${d.message()}`);
  });
  const key = uniqueKey('CF');
  await apiProject(request, key);
  const post = async <T>(url: string, data: unknown) => {
    const res = await request.post(url, { data });
    expect(res.ok(), await res.text()).toBeTruthy();
    return (await res.json()) as T;
  };
  const sprint = await post<{ id: number }>('/api/sprints', { name: `${key} doomed sprint` });
  const label = await post<{ id: number }>('/api/labels', { name: `${key.toLowerCase()}-doomed` });
  const filter = await post<{ id: number }>('/api/filters', {
    name: `${key} doomed filter`,
    criteria: {},
  });

  // Sprint: cancel keeps it, confirm deletes it.
  await page.goto('/backlog');
  const col = column(page, `sprint:${sprint.id}`);
  await col.getByRole('button', { name: 'Delete' }).click();
  const sprintDialog = page.getByRole('dialog', { name: `Delete ${key} doomed sprint?` });
  await expect(sprintDialog).toContainText('Its issues return to the backlog.');
  await sprintDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(col).toBeVisible();
  await col.getByRole('button', { name: 'Delete' }).click();
  await sprintDialog.getByRole('button', { name: 'Delete' }).click();
  await expect(col).toHaveCount(0);

  // Label (project settings).
  const labelName = `${key.toLowerCase()}-doomed`;
  await page.goto(`/p/${key}/settings`);
  await page.getByRole('button', { name: `Delete label ${labelName}` }).click();
  const labelDialog = page.getByRole('dialog', { name: `Delete label “${labelName}”?` });
  await expect(labelDialog).toContainText('It will be removed from all issues.');
  await labelDialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('button', { name: `Delete label ${labelName}` })).toHaveCount(0);
  expect(
    ((await (await request.get('/api/labels')).json()) as { id: number }[]).some(
      (l) => l.id === label.id,
    ),
  ).toBe(false);

  // Saved filter.
  await page.goto(`/search?filter=${filter.id}`);
  await expect(page.getByRole('heading', { name: `${key} doomed filter` })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('dialog', { name: `Delete filter “${key} doomed filter”?` })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByRole('link', { name: `${key} doomed filter` })).toHaveCount(0);
});

test('9. the board updates live when Claude changes an issue (PLAN-10)', async ({
  page,
  request,
}) => {
  const key = uniqueKey('LV');
  const p = await apiProject(request, key);
  const statuses = (await (await request.get(`/api/projects/${p.id}/statuses`)).json()) as {
    id: number;
  }[];
  const issue = await apiIssue(request, { projectId: p.id, title: `${key} live card` });
  // Listen before navigating: the stream connects while the page loads.
  const live = page.waitForResponse((r) => r.url().endsWith('/api/events'));
  await page.goto(`/p/${key}`);
  const todoCol = column(page, `all:${statuses[0]!.id}`);
  const doneCol = column(page, `all:${statuses[2]!.id}`);
  await expect(todoCol.getByText(`${key} live card`)).toBeVisible();
  expect((await live).headers()['content-type']).toContain('text/event-stream');

  const claude = { 'x-planner-actor': 'claude' };
  await request.post(`/api/issues/${issue.id}/move`, {
    data: { statusId: statuses[2]!.id },
    headers: claude,
  });
  await expect(doneCol.getByText(`${key} live card`)).toBeVisible({ timeout: 2000 });
  // PLAN-11: a card moved by someone else is marked (glide + highlight).
  const marked = (title: string) => page.locator('[data-live-moved]', { hasText: title });
  // The mark fades by itself after 1.5 s, so "not marked" must be a one-shot snapshot taken
  // as the card lands (the mark is set in the same commit), never a retrying assertion.
  const markedNow = async (title: string) => marked(title).count();
  await expect(marked(`${key} live card`)).toHaveCount(1);

  await request.post('/api/issues', {
    data: { projectId: p.id, title: `${key} new from Claude` },
    headers: claude,
  });
  await expect(todoCol.getByText(`${key} new from Claude`)).toBeVisible({ timeout: 2000 });
  await expect(marked(`${key} new from Claude`)).toHaveCount(1);

  // This tab's own changes, right after Claude's (inside the remote window), are not marked.
  await doneCol.getByText(`${key} live card`).click();
  const panel = page.getByRole('complementary', { name: 'Issue details' });
  await panel.getByLabel('Status').selectOption({ label: 'To Do' });
  await expect(todoCol.getByText(`${key} live card`)).toBeVisible();
  expect(await markedNow(`${key} live card`)).toBe(0);

  await panel.getByRole('button', { name: 'Close panel' }).click();
  await expect(panel).toHaveCount(0);
  const card = page.locator('[data-issue-id]', { hasText: `${key} live card` });
  await dragTo(page, card, doneCol);
  await expect(doneCol.getByText(`${key} live card`)).toBeVisible();
  expect(await markedNow(`${key} live card`)).toBe(0);
});

test('10. the backlog updates live when Claude plans an issue into a sprint (PLAN-12)', async ({
  page,
  request,
}) => {
  const key = uniqueKey('LB');
  const p = await apiProject(request, key);
  const issue = await apiIssue(request, { projectId: p.id, title: `${key} to plan` });
  const sprint = (await (
    await request.post('/api/sprints', { data: { name: `${key} sprint` } })
  ).json()) as { id: number };

  const live = page.waitForResponse((r) => r.url().endsWith('/api/events'));
  await page.goto('/backlog');
  await page.getByLabel('Project filter').selectOption({ label: key });
  await live;
  await expect(column(page, 'backlog').getByText(`${key} to plan`)).toBeVisible();

  await request.post(`/api/issues/${issue.id}/move`, {
    data: { sprintId: sprint.id },
    headers: { 'x-planner-actor': 'claude' },
  });
  const sprintCol = column(page, `sprint:${sprint.id}`);
  await expect(sprintCol.getByText(`${key} to plan`)).toBeVisible({ timeout: 2000 });
  await expect(sprintCol.locator('[data-live-moved]', { hasText: `${key} to plan` })).toHaveCount(
    1,
  );
});
