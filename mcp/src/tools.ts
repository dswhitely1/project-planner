import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  ISSUE_TYPES,
  PRIORITIES,
  STATUS_CATEGORIES,
  toLocalDate,
  zLocalDate,
  type Issue,
  type IssueCriteria,
  type UpdateIssueInput,
} from '@planner/shared';
import { z } from 'zod';
import { PlannerError, type PlannerClient } from './client';
import { issueDetail, issueLine, issueList, makeCtx, todayText } from './format';

const COMMENT_PREFIX = '**[Claude]** ';

const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }] });

/** Wraps a handler so planner/API errors come back as tool errors, not crashes. */
function safe<A>(fn: (args: A) => Promise<string>) {
  return async (args: A) => {
    try {
      return text(await fn(args));
    } catch (err) {
      const message =
        err instanceof PlannerError ? err.message : `Unexpected error: ${String(err)}`;
      return { ...text(message), isError: true };
    }
  };
}

const issueKey = z
  .string()
  .regex(/^[A-Za-z]{2,10}-\d+$/, 'Expected an issue key like HOME-12')
  .describe('Issue key, e.g. HOME-12');
const projectKey = z.string().min(2).max(10).describe('Project key, e.g. HOME');
const statusRef = z
  .string()
  .min(1)
  .describe(
    'Status name in the project (e.g. "In Progress") or a category: todo, in_progress, done',
  );
const sprintRef = z
  .string()
  .min(1)
  .describe('Open sprint name, "active" for the active sprint, or "backlog" for no sprint');

const READ = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

export function registerTools(server: McpServer, client: PlannerClient) {
  /** Name lookups for rendering, including parent keys of issues whose parent isn't listed. */
  const ctxFor = async (issues: Issue[] = []) => {
    const known = new Set(issues.map((i) => i.id));
    const missingParents = [
      ...new Set(
        issues.map((i) => i.parentId).filter((id): id is number => id !== null && !known.has(id)),
      ),
    ];
    const [statuses, labels, sprints, parents] = await Promise.all([
      client.statuses(),
      client.labels(),
      client.sprints(),
      Promise.all(missingParents.map((id) => client.issue(String(id)))),
    ]);
    return makeCtx(statuses, labels, sprints, [...issues, ...parents]);
  };

  server.registerTool(
    'today',
    {
      title: "Today's plan",
      description:
        'What the user should work on: overdue, carried over (planned earlier, not done), planned for today, in progress in the active sprint, and upcoming work for the next 7 days. Use at the start of a session.',
      inputSchema: {
        date: zLocalDate.optional().describe('Local date YYYY-MM-DD; defaults to today'),
      },
      annotations: READ,
    },
    safe(async ({ date }: { date?: string }) => {
      const t = await client.today(date ?? toLocalDate(new Date()));
      const all = [
        t.overdue,
        t.carriedOver,
        t.today,
        t.inProgress,
        ...t.upcoming.map((d) => d.issues),
      ].flat();
      return todayText(t, await ctxFor(all));
    }),
  );

  server.registerTool(
    'search_issues',
    {
      title: 'Search issues',
      description:
        'Find issues by text (titles, descriptions, comments, keys) and filters. Returns one line per issue.',
      inputSchema: {
        text: z.string().max(200).optional().describe('Full-text query'),
        project: projectKey.optional(),
        status: z
          .enum(['open', ...STATUS_CATEGORIES])
          .optional()
          .describe('"open" = not done; or a category'),
        types: z.array(z.enum(ISSUE_TYPES)).optional(),
        priority: z.enum(PRIORITIES).optional(),
        sprint: sprintRef.optional(),
        limit: z.number().int().min(1).max(200).default(50),
      },
      annotations: READ,
    },
    safe(
      async (a: {
        text?: string;
        project?: string;
        status?: 'open' | (typeof STATUS_CATEGORIES)[number];
        types?: (typeof ISSUE_TYPES)[number][];
        priority?: (typeof PRIORITIES)[number];
        sprint?: string;
        limit: number;
      }) => {
        const c: IssueCriteria = { limit: a.limit + 1 };
        if (a.text) c.text = a.text;
        if (a.project) c.projectIds = [(await client.projectByKey(a.project)).id];
        if (a.status)
          c.statusCategories = a.status === 'open' ? ['todo', 'in_progress'] : [a.status];
        if (a.types?.length) c.types = a.types;
        if (a.priority) c.priorities = [a.priority];
        if (a.sprint) {
          const s = a.sprint.trim().toLowerCase();
          c.sprint =
            s === 'backlog' || s === 'active'
              ? s
              : ((await client.resolveSprint(a.sprint)) ?? 'backlog');
        }
        const found = await client.issues(c);
        const shown = found.slice(0, a.limit);
        const more =
          found.length > a.limit ? `\n(more results; narrow the search or raise limit)` : '';
        return `${shown.length} issue(s)\n${issueList(shown, await ctxFor(shown))}${more}`;
      },
    ),
  );

  server.registerTool(
    'get_issue',
    {
      title: 'Get issue',
      description:
        'Full details of one issue: fields, description, subtasks/children, comments, and recent activity.',
      inputSchema: { key: issueKey },
      annotations: READ,
    },
    safe(async ({ key }: { key: string }) => {
      const i = await client.issue(key);
      const [children, comments, activity] = await Promise.all([
        i.type === 'subtask'
          ? Promise.resolve([])
          : client.issues({ parentId: i.id, includeArchived: true }),
        client.comments(i.id),
        client.activity(i.id),
      ]);
      return issueDetail(i, await ctxFor([i, ...children]), children, comments, activity);
    }),
  );

  server.registerTool(
    'list_projects',
    {
      title: 'List projects',
      description:
        'Projects (keys), their status columns, labels, and open sprints. Use to learn valid names.',
      inputSchema: {},
      annotations: READ,
    },
    safe(async () => {
      const [projects, statuses, labels, sprints] = await Promise.all([
        client.projects(),
        client.statuses(),
        client.labels(),
        client.sprints(),
      ]);
      const lines = projects.map((p) => {
        const cols = statuses
          .filter((s) => s.projectId === p.id)
          .sort((a, b) => a.position - b.position)
          .map((s) => `${s.name} (${s.category})`);
        return `- ${p.key}: ${p.name} — statuses: ${cols.join(', ')}`;
      });
      const open = sprints.filter((s) => s.state !== 'closed');
      return [
        `## Projects (${projects.length})`,
        lines.join('\n') || '(none)',
        '',
        `## Labels: ${labels.map((l) => l.name).join(', ') || '(none)'}`,
        `## Open sprints: ${open.map((s) => `${s.name} (${s.state}${s.endDate ? `, ends ${s.endDate}` : ''})`).join(', ') || '(none)'}`,
      ].join('\n');
    }),
  );

  server.registerTool(
    'create_issue',
    {
      title: 'Create issue',
      description:
        'Create an issue. Use for bugs, TODOs and follow-ups discovered while working. Subtasks need a parent (story/task/bug); stories/tasks/bugs may have an epic parent.',
      inputSchema: {
        project: projectKey,
        title: z.string().min(1).max(255),
        type: z.enum(ISSUE_TYPES).default('task'),
        description: z.string().max(100_000).optional().describe('Markdown'),
        priority: z.enum(PRIORITIES).optional(),
        status: statusRef.optional(),
        parent: issueKey.optional().describe('Parent issue key'),
        labels: z.array(z.string()).optional().describe('Existing label names'),
        sprint: sprintRef.optional(),
        dueDate: zLocalDate.optional(),
        plannedDate: zLocalDate.optional().describe('Day the user plans to work on it'),
        estimate: z.number().min(0).max(1000).optional(),
      },
      annotations: WRITE,
    },
    safe(
      async (a: {
        project: string;
        title: string;
        type: (typeof ISSUE_TYPES)[number];
        description?: string;
        priority?: (typeof PRIORITIES)[number];
        status?: string;
        parent?: string;
        labels?: string[];
        sprint?: string;
        dueDate?: string;
        plannedDate?: string;
        estimate?: number;
      }) => {
        const p = await client.projectByKey(a.project);
        const created = await client.createIssue({
          projectId: p.id,
          title: a.title,
          type: a.type,
          ...(a.description !== undefined && { description: a.description }),
          ...(a.priority && { priority: a.priority }),
          ...(a.status && { statusId: (await client.resolveStatus(p.id, a.status)).id }),
          ...(a.parent && { parentId: (await client.issue(a.parent)).id }),
          ...(a.labels?.length && { labelIds: await client.resolveLabels(a.labels) }),
          ...(a.sprint && { sprintId: await client.resolveSprint(a.sprint) }),
          ...(a.dueDate && { dueDate: a.dueDate }),
          ...(a.plannedDate && { plannedDate: a.plannedDate }),
          ...(a.estimate !== undefined && { estimate: a.estimate }),
        });
        return `Created ${issueLine(created, await ctxFor([created]))}`;
      },
    ),
  );

  server.registerTool(
    'update_issue',
    {
      title: 'Update issue',
      description:
        'Change fields of an issue. Pass only what should change; pass null to clear a date, estimate or parent. Use move_issue to change status.',
      inputSchema: {
        key: issueKey,
        title: z.string().min(1).max(255).optional(),
        description: z
          .string()
          .max(100_000)
          .optional()
          .describe('Markdown; replaces the whole description'),
        type: z.enum(ISSUE_TYPES).optional(),
        priority: z.enum(PRIORITIES).optional(),
        dueDate: zLocalDate.nullable().optional(),
        plannedDate: zLocalDate.nullable().optional(),
        estimate: z.number().min(0).max(1000).nullable().optional(),
        parent: issueKey.nullable().optional(),
        labels: z.array(z.string()).optional().describe('Replaces all labels'),
        sprint: sprintRef.optional(),
      },
      annotations: WRITE,
    },
    safe(
      async (a: {
        key: string;
        title?: string;
        description?: string;
        type?: (typeof ISSUE_TYPES)[number];
        priority?: (typeof PRIORITIES)[number];
        dueDate?: string | null;
        plannedDate?: string | null;
        estimate?: number | null;
        parent?: string | null;
        labels?: string[];
        sprint?: string;
      }) => {
        const before = await client.issue(a.key);
        const patch: UpdateIssueInput = {};
        if (a.title !== undefined) patch.title = a.title;
        if (a.description !== undefined) patch.description = a.description;
        if (a.type !== undefined) patch.type = a.type;
        if (a.priority !== undefined) patch.priority = a.priority;
        if (a.dueDate !== undefined) patch.dueDate = a.dueDate;
        if (a.plannedDate !== undefined) patch.plannedDate = a.plannedDate;
        if (a.estimate !== undefined) patch.estimate = a.estimate;
        if (a.parent !== undefined)
          patch.parentId = a.parent === null ? null : (await client.issue(a.parent)).id;
        if (a.labels !== undefined) patch.labelIds = await client.resolveLabels(a.labels);
        if (a.sprint !== undefined) patch.sprintId = await client.resolveSprint(a.sprint);
        if (Object.keys(patch).length === 0)
          throw new PlannerError('Nothing to update: pass at least one field.');
        const after = await client.updateIssue(before.id, patch);
        return `Updated ${issueLine(after, await ctxFor([after]))}`;
      },
    ),
  );

  server.registerTool(
    'move_issue',
    {
      title: 'Move issue to a status',
      description:
        'Change an issue\'s status, e.g. to "In Progress" when starting work or "done" when finished and verified.',
      inputSchema: { key: issueKey, status: statusRef },
      annotations: WRITE,
    },
    safe(async ({ key, status }: { key: string; status: string }) => {
      const i = await client.issue(key);
      const [target, all] = await Promise.all([
        client.resolveStatus(i.projectId, status),
        client.statuses(),
      ]);
      const from = all.find((s) => s.id === i.statusId)?.name ?? '?';
      if (target.id === i.statusId) return `${i.key} is already in ${target.name}.`;
      await client.updateIssue(i.id, { statusId: target.id });
      return `${i.key}: ${from} → ${target.name}`;
    }),
  );

  server.registerTool(
    'add_comment',
    {
      title: 'Comment on issue',
      description:
        'Add a markdown comment to an issue, e.g. what was done, commit hashes, test results. It is marked as written by Claude.',
      inputSchema: { key: issueKey, body: z.string().min(1).max(50_000) },
      annotations: WRITE,
    },
    safe(async ({ key, body }: { key: string; body: string }) => {
      const i = await client.issue(key);
      await client.addComment(i.id, `${COMMENT_PREFIX}${body}`);
      return `Commented on ${i.key}.`;
    }),
  );
}
