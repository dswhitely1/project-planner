import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DraftInput } from './DraftInput';

function setup(value = 'Old title') {
  const onCommit = vi.fn();
  const view = render(<DraftInput aria-label="Title" value={value} onCommit={onCommit} />);
  const input = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Title' });
  const rerender = (v: string) =>
    view.rerender(<DraftInput aria-label="Title" value={v} onCommit={onCommit} />);
  return { onCommit, input, rerender };
}

describe('DraftInput', () => {
  it('follows new values while not being edited', () => {
    const { input, rerender } = setup();
    rerender('Renamed by Claude');
    expect(input()).toHaveValue('Renamed by Claude');
  });

  it('keeps the draft (and focus) when a new value arrives mid-edit, then commits it', async () => {
    const { input, rerender, onCommit } = setup();
    await userEvent.click(input());
    await userEvent.keyboard(' (mine)');
    rerender('Renamed by Claude');
    expect(input()).toHaveValue('Old title (mine)');
    expect(input()).toHaveFocus();
    await userEvent.tab();
    expect(onCommit).toHaveBeenCalledWith('Old title (mine)');
  });

  it('commits on Enter and does not commit an unchanged value', async () => {
    const { input, onCommit } = setup();
    await userEvent.click(input());
    await userEvent.keyboard('{Enter}');
    expect(onCommit).not.toHaveBeenCalled();
    expect(input()).not.toHaveFocus();
    await userEvent.click(input());
    await userEvent.keyboard('!{Enter}');
    expect(onCommit).toHaveBeenCalledWith('Old title!');
  });

  it('reverts on Escape, picking up any value that arrived meanwhile', async () => {
    const { input, rerender, onCommit } = setup();
    await userEvent.click(input());
    await userEvent.keyboard('xyz');
    rerender('Renamed by Claude');
    await userEvent.keyboard('{Escape}');
    expect(input()).toHaveValue('Renamed by Claude');
    expect(onCommit).not.toHaveBeenCalled();
  });
});
