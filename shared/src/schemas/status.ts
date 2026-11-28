import { z } from 'zod';
import { zId } from './common';

export const STATUS_CATEGORIES = ['todo', 'in_progress', 'done'] as const;
export const StatusCategorySchema = z.enum(STATUS_CATEGORIES);
export type StatusCategory = z.infer<typeof StatusCategorySchema>;

export const StatusSchema = z.object({
  id: zId,
  projectId: zId,
  name: z.string(),
  category: StatusCategorySchema,
  position: z.number().int(),
});
export type Status = z.infer<typeof StatusSchema>;

export const CreateStatusSchema = z.object({
  name: z.string().trim().min(1).max(50),
  category: StatusCategorySchema,
});
export type CreateStatusInput = z.infer<typeof CreateStatusSchema>;

export const UpdateStatusSchema = CreateStatusSchema.partial();
export type UpdateStatusInput = z.infer<typeof UpdateStatusSchema>;
