import { asc, eq } from 'drizzle-orm';
import type { Comment } from '@planner/shared';
import type { Db, DbOrTx } from '../../db/client';
import { comments, issues } from '../../db/schema';
import { notFound } from '../../lib/errors';
import { nowIso } from '../../lib/time';
import { currentActor } from '../../lib/actor';
import { record } from '../activity/service';
import { getRow as getIssueRow } from '../issues/service';

const excerpt = (s: string) => (s.length > 120 ? `${s.slice(0, 117)}...` : s);

export function list(db: DbOrTx, issueId: number): Comment[] {
  getIssueRow(db, issueId);
  return db
    .select()
    .from(comments)
    .where(eq(comments.issueId, issueId))
    .orderBy(asc(comments.createdAt), asc(comments.id))
    .all();
}

function get(db: DbOrTx, id: number): Comment {
  const row = db.select().from(comments).where(eq(comments.id, id)).get();
  if (!row) throw notFound('Comment');
  return row;
}

const touch = (tx: DbOrTx, issueId: number) =>
  tx.update(issues).set({ updatedAt: nowIso() }).where(eq(issues.id, issueId)).run();

export function create(db: Db, issueId: number, body: string): Comment {
  return db.transaction((tx) => {
    getIssueRow(tx, issueId);
    const c = tx
      .insert(comments)
      .values({ issueId, body, author: currentActor() })
      .returning()
      .get();
    record(tx, issueId, 'commented', { to: excerpt(body) });
    touch(tx, issueId);
    return c;
  });
}

export function update(db: Db, id: number, body: string): Comment {
  return db.transaction((tx) => {
    const before = get(tx, id);
    if (before.body === body) return before;
    const c = tx
      .update(comments)
      .set({ body, updatedAt: nowIso() })
      .where(eq(comments.id, id))
      .returning()
      .get();
    record(tx, before.issueId, 'comment_edited', { from: excerpt(before.body), to: excerpt(body) });
    touch(tx, before.issueId);
    return c;
  });
}

export function remove(db: Db, id: number): void {
  db.transaction((tx) => {
    const before = get(tx, id);
    tx.delete(comments).where(eq(comments.id, id)).run();
    record(tx, before.issueId, 'comment_deleted', { from: excerpt(before.body) });
    touch(tx, before.issueId);
  });
}
