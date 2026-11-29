import { z } from 'zod';
import { IssueSchema } from './issue';

export const TodaySchema = z.object({
  date: z.string(),
  overdue: z.array(IssueSchema),
  /** Unfinished, planned for an earlier day, not overdue (ADR-005). */
  carriedOver: z.array(IssueSchema),
  today: z.array(IssueSchema),
  inProgress: z.array(IssueSchema),
  /** Next 7 days, grouped by each issue's earliest due/planned date in the window (ADR-007). */
  upcoming: z.array(z.object({ date: z.string(), issues: z.array(IssueSchema) })),
});
export type Today = z.infer<typeof TodaySchema>;
