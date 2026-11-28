import { z } from 'zod';
import { zId, zLocalDate, zTimestamp } from './common';

export const ISSUE_TYPES = ['epic', 'story', 'task', 'bug', 'subtask'] as const;
export const IssueTypeSchema = z.enum(ISSUE_TYPES);
export type IssueType = z.infer<typeof IssueTypeSchema>;

export const PRIORITIES = ['highest', 'high', 'medium', 'low', 'lowest'] as const;
export const PrioritySchema = z.enum(PRIORITIES);
export type Priority = z.infer<typeof PrioritySchema>;

export const IssueSchema = z.object({
  id: zId,
  projectId: zId,
  seq: z.number().int().positive(),
  key: z.string(),
  type: IssueTypeSchema,
  title: z.string(),
  description: z.string(),
  statusId: zId,
  priority: PrioritySchema,
  parentId: zId.nullable(),
  sprintId: zId.nullable(),
  dueDate: zLocalDate.nullable(),
  plannedDate: zLocalDate.nullable(),
  estimate: z.number().nullable(),
  rank: z.string(),
  completedAt: zTimestamp.nullable(),
  createdAt: zTimestamp,
  updatedAt: zTimestamp,
  labelIds: z.array(zId),
});
export type Issue = z.infer<typeof IssueSchema>;

const zTitle = z.string().trim().min(1).max(255);
const zDescription = z.string().max(100_000);
const zEstimate = z.number().min(0).max(1000);

export const CreateIssueSchema = z.object({
  projectId: zId,
  type: IssueTypeSchema.default('task'),
  title: zTitle,
  description: zDescription.default(''),
  statusId: zId.optional(),
  priority: PrioritySchema.default('medium'),
  parentId: zId.nullable().optional(),
  sprintId: zId.nullable().optional(),
  dueDate: zLocalDate.nullable().optional(),
  plannedDate: zLocalDate.nullable().optional(),
  estimate: zEstimate.nullable().optional(),
  labelIds: z.array(zId).optional(),
});
export type CreateIssueInput = z.input<typeof CreateIssueSchema>;

export const UpdateIssueSchema = z
  .object({
    type: IssueTypeSchema,
    title: zTitle,
    description: zDescription,
    statusId: zId,
    priority: PrioritySchema,
    parentId: zId.nullable(),
    sprintId: zId.nullable(),
    dueDate: zLocalDate.nullable(),
    plannedDate: zLocalDate.nullable(),
    estimate: zEstimate.nullable(),
    labelIds: z.array(zId),
  })
  .partial();
export type UpdateIssueInput = z.infer<typeof UpdateIssueSchema>;

/**
 * Drag-and-drop move. `prevId` is the issue that should end up directly before
 * the moved issue, `nextId` directly after (either may be null at list ends).
 * `sprintId`: undefined = unchanged, null = backlog.
 */
export const MoveIssueSchema = z.object({
  statusId: zId.optional(),
  sprintId: zId.nullable().optional(),
  prevId: zId.nullable().optional(),
  nextId: zId.nullable().optional(),
});
export type MoveIssueInput = z.infer<typeof MoveIssueSchema>;
