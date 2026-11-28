import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IssueCriteria } from '@planner/shared';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { FilterBuilder, setScalar, toggleIn } from './FilterBuilder';

describe('criteria helpers', () => {
  it('toggles values and drops empty arrays', () => {
    const a = toggleIn({}, 'types', 'bug');
    expect(a).toEqual({ types: ['bug'] });
    expect(toggleIn(a, 'types', 'task')).toEqual({ types: ['bug', 'task'] });
    expect(toggleIn(a, 'types', 'bug')).toEqual({});
  });
  it('sets and clears scalars', () => {
    expect(setScalar({}, 'sprint', 'active')).toEqual({ sprint: 'active' });
    expect(setScalar({ sprint: 'active' }, 'sprint', '')).toEqual({});
    expect(setScalar({ includeArchived: true }, 'includeArchived', false)).toEqual({});
  });
});

function Harness({ onValue }: { onValue: (c: IssueCriteria) => void }) {
  const [v, setV] = useState<IssueCriteria>({});
  return (
    <FilterBuilder
      value={v}
      onChange={(c) => {
        setV(c);
        onValue(c);
      }}
      projects={[
        {
          id: 1,
          key: 'HOME',
          name: 'Home',
          color: '#000000',
          archivedAt: null,
          createdAt: '',
          updatedAt: '',
        },
      ]}
      labels={[]}
      sprints={[]}
      epics={[
        {
          id: 9,
          projectId: 1,
          seq: 1,
          key: 'HOME-1',
          type: 'epic',
          title: 'Big thing',
          description: '',
          statusId: 1,
          priority: 'medium',
          parentId: null,
          sprintId: null,
          dueDate: null,
          plannedDate: null,
          estimate: null,
          rank: 'a0',
          completedAt: null,
          createdAt: '',
          updatedAt: '',
          labelIds: [],
        },
      ]}
    />
  );
}

describe('FilterBuilder', () => {
  it('builds criteria from chip clicks and selects', async () => {
    let last: IssueCriteria = {};
    render(<Harness onValue={(c) => (last = c)} />);
    await userEvent.click(screen.getByRole('button', { name: 'HOME' }));
    await userEvent.click(screen.getByRole('button', { name: 'bug' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await userEvent.selectOptions(screen.getByLabelText('Sprint'), 'backlog');
    expect(last).toEqual({
      projectIds: [1],
      types: ['bug'],
      statusCategories: ['done'],
      sprint: 'backlog',
    });
    expect(screen.getByRole('button', { name: 'bug' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'bug' }));
    expect(last).not.toHaveProperty('types');
    await userEvent.selectOptions(screen.getByLabelText('Epic'), '9');
    expect(last).toMatchObject({ epicId: 9 });
    await userEvent.selectOptions(screen.getByLabelText('Epic'), '');
    expect(last).not.toHaveProperty('epicId');
  });
});
