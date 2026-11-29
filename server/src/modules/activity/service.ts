import { asc, eq } from 'drizzle-orm';
import type { Activity, ActivityKind } from '@planner/shared';
import type { DbOrTx } from '../../db/client';
import { activity } from '../../db/schema';
import { currentActor } from '../../lib/actor';

export interface Change {
  field: string;
  from: string | null;
  to: string | null;
}

export function record(
  tx: DbOrTx,
  issueId: number,
  kind: ActivityKind,
  change?: Partial<Change>,
): void {
  tx.insert(activity)
    .values({
      issueId,
      kind,
      field: change?.field ?? null,
      fromValue: change?.from ?? null,
      toValue: change?.to ?? null,
      actor: currentActor(),
    })
    .run();
}

/** Records one `field_changed` (or given kind) row per changed field (ADR-004). */
export function recordChanges(
  tx: DbOrTx,
  issueId: number,
  changes: Change[],
  kind: ActivityKind = 'field_changed',
): void {
  for (const ch of changes) {
    if (ch.from === ch.to) continue;
    record(tx, issueId, kind, ch);
  }
}

export function listForIssue(db: DbOrTx, issueId: number): Activity[] {
  return db
    .select()
    .from(activity)
    .where(eq(activity.issueId, issueId))
    .orderBy(asc(activity.createdAt), asc(activity.id))
    .all();
}
