import type {
  Activity,
  Comment,
  CreateIssueInput,
  Issue,
  IssueCriteria,
  Label,
  Project,
  Sprint,
  Status,
  StatusCategory,
  Today,
  UpdateIssueInput,
} from '@planner/shared';

/** An error whose message is safe and useful to show to the model. */
export class PlannerError extends Error {}

/** Thin, typed client over the planner's HTTP API (ADR-008: never touches the DB). */
export class PlannerClient {
  /** `actor` is sent as X-Planner-Actor so history attributes changes (ADR-009). */
  constructor(
    private readonly baseUrl: string,
    private readonly actor = 'claude',
  ) {}

  private async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/api${path}`, {
        method,
        headers: {
          'x-planner-actor': this.actor,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new PlannerError(
        `The planner isn't reachable at ${this.baseUrl}. Start it with \`npm start\` in the project directory.`,
      );
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data: unknown = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const err = (data as { error?: { message?: string; details?: unknown } } | null)?.error;
      const details =
        err?.details && Array.isArray(err.details)
          ? ` (${(err.details as { path?: unknown[]; message?: string }[])
              .map((d) => `${(d.path ?? []).join('.') || 'input'}: ${d.message}`)
              .join('; ')})`
          : '';
      throw new PlannerError(`${err?.message ?? `HTTP ${res.status}`}${details}`);
    }
    return data as T;
  }

  // ---------- raw endpoints ----------
  projects = (includeArchived = false) =>
    this.req<Project[]>('GET', `/projects${includeArchived ? '?includeArchived=true' : ''}`);
  statuses = () => this.req<Status[]>('GET', '/statuses');
  labels = () => this.req<Label[]>('GET', '/labels');
  sprints = () => this.req<Sprint[]>('GET', '/sprints');
  today = (date: string) => this.req<Today>('GET', `/today?date=${date}`);
  issue = (key: string) => this.req<Issue>('GET', `/issues/${encodeURIComponent(key)}`);
  issues = (criteria: IssueCriteria) =>
    this.req<Issue[]>('GET', `/issues?criteria=${encodeURIComponent(JSON.stringify(criteria))}`);
  comments = (id: number) => this.req<Comment[]>('GET', `/issues/${id}/comments`);
  activity = (id: number) => this.req<Activity[]>('GET', `/issues/${id}/activity`);
  createIssue = (input: CreateIssueInput) => this.req<Issue>('POST', '/issues', input);
  updateIssue = (id: number, patch: UpdateIssueInput) =>
    this.req<Issue>('PATCH', `/issues/${id}`, patch);
  addComment = (id: number, body: string) =>
    this.req<Comment>('POST', `/issues/${id}/comments`, { body });

  // ---------- name/key resolution (the model never sees numeric ids) ----------

  async projectByKey(key: string): Promise<Project> {
    const all = await this.projects(true);
    const p = all.find((x) => x.key === key.toUpperCase());
    if (!p) {
      throw new PlannerError(
        `No project with key "${key}". Projects: ${all.map((x) => x.key).join(', ') || '(none)'}`,
      );
    }
    return p;
  }

  /** Resolves a status by name (case-insensitive) or by category (todo/in_progress/done). */
  async resolveStatus(projectId: number, nameOrCategory: string): Promise<Status> {
    const cols = (await this.statuses())
      .filter((s) => s.projectId === projectId)
      .sort((a, b) => a.position - b.position);
    const wanted = nameOrCategory.trim().toLowerCase();
    const byName = cols.find((s) => s.name.toLowerCase() === wanted);
    if (byName) return byName;
    const category = wanted.replace(/[\s-]+/g, '_') as StatusCategory;
    const byCategory = cols.find((s) => s.category === category);
    if (byCategory) return byCategory;
    throw new PlannerError(
      `No status "${nameOrCategory}". Statuses: ${cols.map((s) => `${s.name} (${s.category})`).join(', ')}`,
    );
  }

  async resolveLabels(names: string[]): Promise<number[]> {
    const all = await this.labels();
    return names.map((n) => {
      const l = all.find((x) => x.name.toLowerCase() === n.trim().toLowerCase());
      if (!l) {
        throw new PlannerError(
          `No label "${n}". Labels: ${all.map((x) => x.name).join(', ') || '(none)'}`,
        );
      }
      return l.id;
    });
  }

  /** "backlog" → null, "active" → the active sprint, otherwise a sprint by name. */
  async resolveSprint(name: string): Promise<number | null> {
    const wanted = name.trim().toLowerCase();
    if (wanted === 'backlog' || wanted === 'none') return null;
    const all = (await this.sprints()).filter((s) => s.state !== 'closed');
    const s =
      wanted === 'active'
        ? all.find((x) => x.state === 'active')
        : all.find((x) => x.name.toLowerCase() === wanted);
    if (!s) {
      throw new PlannerError(
        `No open sprint "${name}". Open sprints: ${all.map((x) => `${x.name} (${x.state})`).join(', ') || '(none)'}; or use "backlog".`,
      );
    }
    return s.id;
  }
}
