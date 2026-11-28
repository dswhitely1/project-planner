import type { IssueType } from '@planner/shared';

/** Which parent types each issue type may have (rule 2). `null` = may be top-level. */
const ALLOWED_PARENTS: Record<IssueType, { types: IssueType[]; required: boolean }> = {
  epic: { types: [], required: false },
  story: { types: ['epic'], required: false },
  task: { types: ['epic'], required: false },
  bug: { types: ['epic'], required: false },
  subtask: { types: ['story', 'task', 'bug'], required: true },
};

export function parentAllowed(childType: IssueType, parentType: IssueType | null): boolean {
  const rule = ALLOWED_PARENTS[childType];
  if (parentType === null) return !rule.required;
  return rule.types.includes(parentType);
}

export function describeParentRule(childType: IssueType): string {
  const rule = ALLOWED_PARENTS[childType];
  if (rule.types.length === 0) return `A ${childType} cannot have a parent`;
  const allowed = rule.types.join(' or ');
  return rule.required
    ? `A ${childType} must have a parent of type ${allowed}`
    : `A ${childType} can only have a parent of type ${allowed}`;
}
