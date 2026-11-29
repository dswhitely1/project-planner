import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Activity, Comment, Issue, Project } from '@planner/shared';
import { MIGRATIONS_DIR } from '../../db/client';
import { setup, type Ctx } from '../../test/helpers';

let t: Ctx;
let issue: Issue;
beforeEach(async () => {
  t = setup();
  const p = (await t.call<Project>('POST', '/projects', { key: 'HOME', name: 'Home' })).body;
  issue = (await t.call<Issue>('POST', '/issues', { projectId: p.id, title: 'x' })).body;
});

const req = async <T>(method: string, p: string, body?: unknown, actor?: string) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (actor) headers['x-planner-actor'] = actor;
  const res = await t.app.request(`/api${p}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
};

describe('comment author (ADR-010)', () => {
  it('records the author from the request actor, defaulting to user', async () => {
    await req('POST', `/issues/${issue.id}/comments`, { body: 'mine' });
    await req('POST', `/issues/${issue.id}/comments`, { body: 'theirs' }, 'claude');
    const list = await req<Comment[]>('GET', `/issues/${issue.id}/comments`);
    expect(list.map((c) => [c.body, c.author])).toEqual([
      ['mine', 'user'],
      ['theirs', 'claude'],
    ]);
  });

  it('keeps the original author when someone else edits; history records the editor', async () => {
    const c = await req<Comment>('POST', `/issues/${issue.id}/comments`, { body: 'v1' }, 'claude');
    const edited = await req<Comment>('PATCH', `/comments/${c.id}`, { body: 'v2' });
    expect(edited).toMatchObject({ body: 'v2', author: 'claude' });
    const act = await req<Activity[]>('GET', `/issues/${issue.id}/activity`);
    expect(act.filter((a) => a.kind !== 'created').map((a) => `${a.kind}:${a.actor}`)).toEqual([
      'commented:claude',
      'comment_edited:user',
    ]);
  });

  it('backfill migration attributes [Claude]-prefixed comments and strips the prefix', () => {
    const file = fs
      .readdirSync(MIGRATIONS_DIR)
      .find((f) => /^\d+_backfill_claude_comments\.sql$/.test(f));
    expect(file).toBeDefined();
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file!), 'utf8');
    const db = t.db.$client;
    const ins = db.prepare('INSERT INTO comments (issue_id, body) VALUES (?, ?)');
    ins.run(issue.id, '**[Claude]** Fixed in abc123.');
    ins.run(issue.id, 'A note mentioning **[Claude]** mid-text');
    ins.run(issue.id, 'plain');
    for (const stmt of sql.split('--> statement-breakpoint')) db.exec(stmt);
    const rows = db.prepare('SELECT body, author FROM comments ORDER BY id').all();
    expect(rows).toEqual([
      { body: 'Fixed in abc123.', author: 'claude' },
      { body: 'A note mentioning **[Claude]** mid-text', author: 'user' },
      { body: 'plain', author: 'user' },
    ]);
    // FTS follows the rewritten body.
    const hit = db
      .prepare('SELECT count(*) n FROM issues_fts WHERE issues_fts MATCH \'"abc123"\'')
      .get() as { n: number };
    expect(hit.n).toBe(1);
  });
});
