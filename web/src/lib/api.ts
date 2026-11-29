import type {
  Activity,
  Comment,
  CreateIssueInput,
  CreateLabelInput,
  CreateProjectInput,
  CreateSavedFilterInput,
  CreateSprintInput,
  CreateStatusInput,
  Issue,
  IssueCriteria,
  Label,
  MoveIssueInput,
  Project,
  SavedFilter,
  Sprint,
  Status,
  Today,
  UpdateIssueInput,
  UpdateLabelInput,
  UpdateProjectInput,
  UpdateSavedFilterInput,
  UpdateSprintInput,
  UpdateStatusInput,
} from '@planner/shared';
import { CLIENT_ID } from './client-id';
import { closeRemoteWindow } from './remote-window';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  // This tab's own writes must never animate as remote changes (ADR-011).
  if (method !== 'GET') closeRemoteWindow();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'x-planner-client': CLIENT_ID,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)
      ?.error;
    throw new ApiError(
      res.status,
      err?.code ?? 'http_error',
      err?.message ?? res.statusText,
      err?.details,
    );
  }
  return data as T;
}

const q = (criteria: IssueCriteria) => `criteria=${encodeURIComponent(JSON.stringify(criteria))}`;

export const api = {
  projects: {
    list: (includeArchived = false) =>
      req<Project[]>('GET', `/projects${includeArchived ? '?includeArchived=true' : ''}`),
    byKey: (key: string) => req<Project>('GET', `/projects/by-key/${encodeURIComponent(key)}`),
    create: (input: CreateProjectInput) => req<Project>('POST', '/projects', input),
    update: (id: number, input: UpdateProjectInput) =>
      req<Project>('PATCH', `/projects/${id}`, input),
    archive: (id: number) => req<Project>('POST', `/projects/${id}/archive`),
    unarchive: (id: number) => req<Project>('POST', `/projects/${id}/unarchive`),
  },
  statuses: {
    listAll: () => req<Status[]>('GET', '/statuses'),
    create: (projectId: number, input: CreateStatusInput) =>
      req<Status>('POST', `/projects/${projectId}/statuses`, input),
    update: (id: number, input: UpdateStatusInput) =>
      req<Status>('PATCH', `/statuses/${id}`, input),
    remove: (id: number, reassignTo?: number) =>
      req<void>('DELETE', `/statuses/${id}${reassignTo ? `?reassignTo=${reassignTo}` : ''}`),
    reorder: (projectId: number, ids: number[]) =>
      req<Status[]>('POST', `/projects/${projectId}/statuses/reorder`, { ids }),
  },
  labels: {
    list: () => req<Label[]>('GET', '/labels'),
    create: (input: CreateLabelInput) => req<Label>('POST', '/labels', input),
    update: (id: number, input: UpdateLabelInput) => req<Label>('PATCH', `/labels/${id}`, input),
    remove: (id: number) => req<void>('DELETE', `/labels/${id}`),
  },
  issues: {
    list: (criteria: IssueCriteria) => req<Issue[]>('GET', `/issues?${q(criteria)}`),
    get: (idOrKey: string | number) =>
      req<Issue>('GET', `/issues/${encodeURIComponent(String(idOrKey))}`),
    create: (input: CreateIssueInput) => req<Issue>('POST', '/issues', input),
    update: (id: number, input: UpdateIssueInput) => req<Issue>('PATCH', `/issues/${id}`, input),
    move: (id: number, input: MoveIssueInput) => req<Issue>('POST', `/issues/${id}/move`, input),
    remove: (id: number) => req<void>('DELETE', `/issues/${id}`),
    activity: (id: number) => req<Activity[]>('GET', `/issues/${id}/activity`),
    comments: (id: number) => req<Comment[]>('GET', `/issues/${id}/comments`),
    addComment: (id: number, body: string) =>
      req<Comment>('POST', `/issues/${id}/comments`, { body }),
  },
  comments: {
    update: (id: number, body: string) => req<Comment>('PATCH', `/comments/${id}`, { body }),
    remove: (id: number) => req<void>('DELETE', `/comments/${id}`),
  },
  sprints: {
    list: () => req<Sprint[]>('GET', '/sprints'),
    create: (input: CreateSprintInput) => req<Sprint>('POST', '/sprints', input),
    update: (id: number, input: UpdateSprintInput) => req<Sprint>('PATCH', `/sprints/${id}`, input),
    start: (id: number) => req<Sprint>('POST', `/sprints/${id}/start`),
    close: (id: number, moveTo: number | null) =>
      req<{ sprint: Sprint; moved: number }>('POST', `/sprints/${id}/close`, { moveTo }),
    remove: (id: number) => req<void>('DELETE', `/sprints/${id}`),
  },
  search: (text: string, criteria: IssueCriteria) =>
    req<Issue[]>('GET', `/search?${q(criteria)}${text ? `&q=${encodeURIComponent(text)}` : ''}`),
  filters: {
    list: () => req<SavedFilter[]>('GET', '/filters'),
    create: (input: CreateSavedFilterInput) => req<SavedFilter>('POST', '/filters', input),
    update: (id: number, input: UpdateSavedFilterInput) =>
      req<SavedFilter>('PATCH', `/filters/${id}`, input),
    remove: (id: number) => req<void>('DELETE', `/filters/${id}`),
    reorder: (ids: number[]) => req<SavedFilter[]>('POST', '/filters/reorder', { ids }),
  },
  today: (date: string) => req<Today>('GET', `/today?date=${date}`),
};
