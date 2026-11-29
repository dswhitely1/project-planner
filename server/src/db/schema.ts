import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const projects = sqliteTable('projects', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#4f46e5'),
  nextIssueSeq: integer('next_issue_seq').notNull().default(1),
  archivedAt: text('archived_at'),
  createdAt: text('created_at').notNull().default(now),
  updatedAt: text('updated_at').notNull().default(now),
});

export const statuses = sqliteTable(
  'statuses',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category', { enum: ['todo', 'in_progress', 'done'] }).notNull(),
    position: integer('position').notNull(),
  },
  (t) => [index('statuses_project_idx').on(t.projectId, t.position)],
);

export const sprints = sqliteTable('sprints', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  goal: text('goal').notNull().default(''),
  startDate: text('start_date'),
  endDate: text('end_date'),
  state: text('state', { enum: ['planned', 'active', 'closed'] })
    .notNull()
    .default('planned'),
  createdAt: text('created_at').notNull().default(now),
});

export const issues = sqliteTable(
  'issues',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    key: text('key').notNull().unique(),
    type: text('type', { enum: ['epic', 'story', 'task', 'bug', 'subtask'] }).notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    statusId: integer('status_id')
      .notNull()
      .references(() => statuses.id, { onDelete: 'restrict' }),
    priority: text('priority', { enum: ['highest', 'high', 'medium', 'low', 'lowest'] })
      .notNull()
      .default('medium'),
    parentId: integer('parent_id').references((): AnySQLiteColumn => issues.id, {
      onDelete: 'set null',
    }),
    sprintId: integer('sprint_id').references(() => sprints.id, { onDelete: 'set null' }),
    dueDate: text('due_date'),
    plannedDate: text('planned_date'),
    estimate: real('estimate'),
    rank: text('rank').notNull(),
    completedAt: text('completed_at'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [
    uniqueIndex('issues_project_seq_uq').on(t.projectId, t.seq),
    index('issues_project_status_rank_idx').on(t.projectId, t.statusId, t.rank),
    index('issues_sprint_rank_idx').on(t.sprintId, t.rank),
    index('issues_planned_idx').on(t.plannedDate),
    index('issues_due_idx').on(t.dueDate),
    index('issues_parent_idx').on(t.parentId),
  ],
);

export const labels = sqliteTable('labels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  color: text('color').notNull().default('#64748b'),
});

export const issueLabels = sqliteTable(
  'issue_labels',
  {
    issueId: integer('issue_id')
      .notNull()
      .references(() => issues.id, { onDelete: 'cascade' }),
    labelId: integer('label_id')
      .notNull()
      .references(() => labels.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.issueId, t.labelId] }),
    index('issue_labels_label_idx').on(t.labelId),
  ],
);

export const comments = sqliteTable(
  'comments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    issueId: integer('issue_id')
      .notNull()
      .references(() => issues.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    /** Who wrote it (ADR-010). Edits keep the original author. */
    author: text('author').notNull().default('user'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('comments_issue_idx').on(t.issueId, t.createdAt)],
);

export const activity = sqliteTable(
  'activity',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    issueId: integer('issue_id')
      .notNull()
      .references(() => issues.id, { onDelete: 'cascade' }),
    kind: text('kind', {
      enum: ['created', 'field_changed', 'moved', 'commented', 'comment_edited', 'comment_deleted'],
    }).notNull(),
    field: text('field'),
    fromValue: text('from_value'),
    toValue: text('to_value'),
    /** Who made the change (ADR-009): "user", "claude", … */
    actor: text('actor').notNull().default('user'),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [index('activity_issue_idx').on(t.issueId, t.createdAt)],
);

export const savedFilters = sqliteTable('saved_filters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  criteria: text('criteria', { mode: 'json' }).notNull(),
  position: integer('position').notNull(),
});
