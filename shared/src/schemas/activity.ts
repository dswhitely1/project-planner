import { z } from 'zod';
import { zId, zTimestamp } from './common';

export const ACTIVITY_KINDS = [
  'created',
  'field_changed',
  'moved',
  'commented',
  'comment_edited',
  'comment_deleted',
] as const;
export const ActivityKindSchema = z.enum(ACTIVITY_KINDS);
export type ActivityKind = z.infer<typeof ActivityKindSchema>;

export const ActivitySchema = z.object({
  id: zId,
  issueId: zId,
  kind: ActivityKindSchema,
  field: z.string().nullable(),
  fromValue: z.string().nullable(),
  toValue: z.string().nullable(),
  /** Who made the change (ADR-009), e.g. "user" or "claude". */
  actor: z.string(),
  createdAt: zTimestamp,
});
export type Activity = z.infer<typeof ActivitySchema>;
