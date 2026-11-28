import { z } from 'zod';
import { zId } from './common';
import { IssueCriteriaSchema } from './criteria';

export const SavedFilterSchema = z.object({
  id: zId,
  name: z.string(),
  criteria: IssueCriteriaSchema,
  position: z.number().int(),
});
export type SavedFilter = z.infer<typeof SavedFilterSchema>;

export const CreateSavedFilterSchema = z.object({
  name: z.string().trim().min(1).max(100),
  criteria: IssueCriteriaSchema,
});
export type CreateSavedFilterInput = z.infer<typeof CreateSavedFilterSchema>;

export const UpdateSavedFilterSchema = CreateSavedFilterSchema.partial();
export type UpdateSavedFilterInput = z.infer<typeof UpdateSavedFilterSchema>;
