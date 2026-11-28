import { z } from 'zod';
import { zColor, zId, zTimestamp } from './common';

export const PROJECT_KEY_RE = /^[A-Z]{2,10}$/;

export const ProjectSchema = z.object({
  id: zId,
  key: z.string(),
  name: z.string(),
  color: z.string(),
  archivedAt: zTimestamp.nullable(),
  createdAt: zTimestamp,
  updatedAt: zTimestamp,
});
export type Project = z.infer<typeof ProjectSchema>;

export const CreateProjectSchema = z.object({
  key: z.string().regex(PROJECT_KEY_RE, 'Key must be 2–10 uppercase letters'),
  name: z.string().trim().min(1).max(100),
  color: zColor.optional(),
});
export type CreateProjectInput = z.infer<typeof CreateProjectSchema>;

export const UpdateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    color: zColor,
  })
  .partial();
export type UpdateProjectInput = z.infer<typeof UpdateProjectSchema>;
