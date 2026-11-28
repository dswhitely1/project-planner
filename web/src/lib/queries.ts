import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  toLocalDate,
  type Issue,
  type IssueCriteria,
  type Status,
  type StatusCategory,
} from '@planner/shared';
import { useMemo } from 'react';
import { api } from './api';
import { toastError } from './toast';

export const keys = {
  projects: (all = false) => ['projects', all] as const,
  statuses: ['statuses'] as const,
  labels: ['labels'] as const,
  sprints: ['sprints'] as const,
  filters: ['filters'] as const,
  issues: (criteria: IssueCriteria) => ['issues', criteria] as const,
  issue: (key: string) => ['issue', key] as const,
  activity: (id: number) => ['activity', id] as const,
  comments: (id: number) => ['comments', id] as const,
  today: (date: string) => ['today', date] as const,
  search: (text: string, criteria: IssueCriteria) => ['search', text, criteria] as const,
};

/** Everything that can change when an issue changes. */
export function invalidateIssues(qc: QueryClient) {
  for (const k of ['issues', 'issue', 'activity', 'comments', 'today', 'search']) {
    void qc.invalidateQueries({ queryKey: [k] });
  }
}

export const todayLocal = () => toLocalDate(new Date());

export const useProjects = (includeArchived = false) =>
  useQuery({
    queryKey: keys.projects(includeArchived),
    queryFn: () => api.projects.list(includeArchived),
  });
export const useLabels = () => useQuery({ queryKey: keys.labels, queryFn: api.labels.list });
export const useSprints = () => useQuery({ queryKey: keys.sprints, queryFn: api.sprints.list });
export const useFilters = () => useQuery({ queryKey: keys.filters, queryFn: api.filters.list });
export const useIssues = (criteria: IssueCriteria, enabled = true) =>
  useQuery({ queryKey: keys.issues(criteria), queryFn: () => api.issues.list(criteria), enabled });
export const useIssue = (key: string | undefined) =>
  useQuery({
    queryKey: keys.issue(key ?? ''),
    queryFn: () => api.issues.get(key!),
    enabled: !!key,
    retry: false,
  });
export const useToday = (date: string) =>
  useQuery({ queryKey: keys.today(date), queryFn: () => api.today(date) });

export function useStatuses() {
  const q = useQuery({ queryKey: keys.statuses, queryFn: api.statuses.listAll });
  const helpers = useMemo(() => {
    const all = q.data ?? [];
    const byId = new Map(all.map((s) => [s.id, s]));
    const forProject = (projectId: number): Status[] =>
      all.filter((s) => s.projectId === projectId).sort((a, b) => a.position - b.position);
    const firstIn = (projectId: number, category: StatusCategory) =>
      forProject(projectId).find((s) => s.category === category);
    return { all, byId, forProject, firstIn };
  }, [q.data]);
  return { ...q, ...helpers };
}

export function useUpdateIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Parameters<typeof api.issues.update>[1] }) =>
      api.issues.update(id, patch),
    onSuccess: () => invalidateIssues(qc),
    onError: (e) => {
      toastError(e);
      invalidateIssues(qc);
    },
  });
}

export function useCreateIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.issues.create,
    onSuccess: () => invalidateIssues(qc),
    onError: toastError,
  });
}

export function useMoveIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: Parameters<typeof api.issues.move>[1] }) =>
      api.issues.move(id, input),
    // Callers update their local state optimistically; on error we toast and
    // refetch so server state replaces the optimistic one (rollback).
    onError: (e) => toastError(e),
    onSettled: () => invalidateIssues(qc),
  });
}

/** Marks an issue done using the first `done` status of its project. */
export function useMarkDone() {
  const update = useUpdateIssue();
  const { firstIn } = useStatuses();
  return (issue: Issue) => {
    const done = firstIn(issue.projectId, 'done');
    if (done && done.id !== issue.statusId)
      update.mutate({ id: issue.id, patch: { statusId: done.id } });
  };
}
