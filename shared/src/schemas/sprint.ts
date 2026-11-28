import { z } from 'zod';
import { zId, zLocalDate, zTimestamp } from './common';

export const SPRINT_STATES = ['planned', 'active', 'closed'] as const;
export const SprintStateSchema = z.enum(SPRINT_STATES);
export type SprintState = z.infer<typeof SprintStateSchema>;

export const SprintSchema = z.object({
  id: zId,
  name: z.string(),
  goal: z.string(),
  startDate: zLocalDate.nullable(),
  endDate: zLocalDate.nullable(),
  state: SprintStateSchema,
  createdAt: zTimestamp,
});
export type Sprint = z.infer<typeof SprintSchema>;

const base = z.object({
  name: z.string().trim().min(1).max(100),
  goal: z.string().max(1000),
  startDate: zLocalDate.nullable(),
  endDate: zLocalDate.nullable(),
});
const datesOrdered = (v: { startDate?: string | null; endDate?: string | null }) =>
  !v.startDate || !v.endDate || v.startDate <= v.endDate;

export const CreateSprintSchema = base
  .partial({ goal: true, startDate: true, endDate: true })
  .refine(datesOrdered, { message: 'endDate must be on or after startDate', path: ['endDate'] });
export type CreateSprintInput = z.infer<typeof CreateSprintSchema>;

export const UpdateSprintSchema = base
  .partial()
  .refine(datesOrdered, { message: 'endDate must be on or after startDate', path: ['endDate'] });
export type UpdateSprintInput = z.infer<typeof UpdateSprintSchema>;

export const CloseSprintSchema = z.object({ moveTo: zId.nullable() });
export type CloseSprintInput = z.infer<typeof CloseSprintSchema>;
