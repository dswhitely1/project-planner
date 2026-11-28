import type { IssueType } from '@planner/shared';

/** Parent types allowed per issue type (mirrors server rule 2). */
export const PARENT_TYPES: Record<IssueType, IssueType[]> = {
  epic: [],
  story: ['epic'],
  task: ['epic'],
  bug: ['epic'],
  subtask: ['story', 'task', 'bug'],
};
