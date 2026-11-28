import { z } from 'zod';
import { IssueSchema } from './issue';

export const TodaySchema = z.object({
  date: z.string(),
  overdue: z.array(IssueSchema),
  today: z.array(IssueSchema),
  inProgress: z.array(IssueSchema),
});
export type Today = z.infer<typeof TodaySchema>;
