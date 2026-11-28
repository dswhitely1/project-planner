import { z } from 'zod';
import { zId, zLocalDate } from './common';
import { IssueTypeSchema, PrioritySchema } from './issue';
import { StatusCategorySchema } from './status';

/** Single filter shape shared by issue lists, search, and saved filters. */
export const IssueCriteriaSchema = z
  .object({
    text: z.string().trim().max(200).optional(),
    projectIds: z.array(zId).optional(),
    statusIds: z.array(zId).optional(),
    statusCategories: z.array(StatusCategorySchema).optional(),
    types: z.array(IssueTypeSchema).optional(),
    priorities: z.array(PrioritySchema).optional(),
    labelIds: z.array(zId).optional(),
    sprint: z.union([z.literal('backlog'), z.literal('active'), zId]).optional(),
    parentId: zId.optional(),
    epicId: zId.optional(),
    dueFrom: zLocalDate.optional(),
    dueTo: zLocalDate.optional(),
    plannedFrom: zLocalDate.optional(),
    plannedTo: zLocalDate.optional(),
    includeArchived: z.boolean().optional(),
    /** ISO timestamp: done issues are included only if completed on/after it. */
    doneSince: z.iso.datetime().optional(),
    limit: z.number().int().min(1).max(5000).optional(),
  })
  .strict();
export type IssueCriteria = z.infer<typeof IssueCriteriaSchema>;
