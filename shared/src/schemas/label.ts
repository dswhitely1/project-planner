import { z } from 'zod';
import { zColor, zId } from './common';

export const LabelSchema = z.object({ id: zId, name: z.string(), color: z.string() });
export type Label = z.infer<typeof LabelSchema>;

export const CreateLabelSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: zColor.optional(),
});
export type CreateLabelInput = z.infer<typeof CreateLabelSchema>;

export const UpdateLabelSchema = z
  .object({ name: z.string().trim().min(1).max(40), color: zColor })
  .partial();
export type UpdateLabelInput = z.infer<typeof UpdateLabelSchema>;
