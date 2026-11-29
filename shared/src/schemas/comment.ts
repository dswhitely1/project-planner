import { z } from 'zod';
import { zId, zTimestamp } from './common';

export const CommentSchema = z.object({
  id: zId,
  issueId: zId,
  body: z.string(),
  /** Who wrote it (ADR-010), e.g. "user" or "claude". */
  author: z.string(),
  createdAt: zTimestamp,
  updatedAt: zTimestamp,
});
export type Comment = z.infer<typeof CommentSchema>;

export const CommentInputSchema = z.object({ body: z.string().trim().min(1).max(50_000) });
export type CommentInput = z.infer<typeof CommentInputSchema>;
