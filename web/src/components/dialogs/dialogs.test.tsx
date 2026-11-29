import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DialogProvider, useConfirm, usePrompt, type ConfirmOptions, type PromptOptions } from '.';

type Api = {
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  prompt: (o: PromptOptions) => Promise<string | null>;
};

function setup() {
  const api = {} as Api;
  function Grab() {
    api.confirm = useConfirm();
    api.prompt = usePrompt();
    return <button>trigger</button>;
  }
  render(
    <DialogProvider>
      <Grab />
    </DialogProvider>,
  );
  return api;
}

// Returns the pending promise in a tuple: returning it bare from an async fn would await it.
async function open<T>(fn: () => Promise<T>): Promise<[Promise<T>]> {
  let p!: Promise<T>;
  await act(async () => {
    p = fn();
  });
  return [p];
}

describe('confirm', () => {
  it('shows a dialog named by its title and resolves true on confirm', async () => {
    const api = setup();
    const [p] = await open(() =>
      api.confirm({
        title: 'Delete PLAN-1?',
        message: 'Its comments go too.',
        confirmLabel: 'Delete',
      }),
    );
    const d = screen.getByRole('dialog', { name: 'Delete PLAN-1?' });
    expect(d).toHaveTextContent('Its comments go too.');
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await expect(p).resolves.toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('resolves false on Cancel', async () => {
    const api = setup();
    const [p] = await open(() => api.confirm({ title: 'Sure?' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await expect(p).resolves.toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('resolves false on Escape (dialog cancel event)', async () => {
    const api = setup();
    const [p] = await open(() => api.confirm({ title: 'Sure?' }));
    act(() => {
      fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    });
    await expect(p).resolves.toBe(false);
  });

  it('resolves false on a backdrop click', async () => {
    const api = setup();
    const [p] = await open(() => api.confirm({ title: 'Sure?' }));
    await userEvent.click(screen.getByRole('dialog'));
    await expect(p).resolves.toBe(false);
  });

  it('danger: red confirm button, focus starts on Cancel, so Enter cancels', async () => {
    const api = setup();
    const [p] = await open(() =>
      api.confirm({ title: 'Delete?', confirmLabel: 'Delete', danger: true }),
    );
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('btn-danger');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(p).resolves.toBe(false);
  });

  it('non-danger: focus starts on confirm, so Enter confirms', async () => {
    const api = setup();
    const [p] = await open(() => api.confirm({ title: 'Continue?', confirmLabel: 'Continue' }));
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(p).resolves.toBe(true);
  });

  it('returns focus to the element that was focused before it opened', async () => {
    const api = setup();
    const trigger = screen.getByRole('button', { name: 'trigger' });
    trigger.focus();
    const [p] = await open(() => api.confirm({ title: 'Sure?' }));
    expect(trigger).not.toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await p;
    expect(trigger).toHaveFocus();
  });

  it('shows one dialog at a time and queues the next', async () => {
    const api = setup();
    const [first] = await open(() => api.confirm({ title: 'First?' }));
    const [second] = await open(() => api.confirm({ title: 'Second?' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'First?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    await expect(first).resolves.toBe(true);
    expect(screen.getByRole('dialog', { name: 'Second?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await expect(second).resolves.toBe(false);
  });
});

describe('prompt', () => {
  it('autofocuses the input with the initial value selected and resolves the trimmed value', async () => {
    const api = setup();
    const [p] = await open(() =>
      api.prompt({ title: 'Rename filter', label: 'Name', initialValue: 'old name' }),
    );
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
    expect(input).toHaveFocus();
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe('old name'.length);
    await userEvent.keyboard('  new name  {Enter}');
    await expect(p).resolves.toBe('new name');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('disables Save while the input is blank', async () => {
    const api = setup();
    const [p] = await open(() => api.prompt({ title: 'Name this filter', label: 'Name' }));
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    await userEvent.keyboard('   ');
    expect(save).toBeDisabled();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('x');
    expect(save).toBeEnabled();
    await userEvent.keyboard('{Enter}');
    await expect(p).resolves.toBe('x');
  });

  it('resolves null on Cancel', async () => {
    const api = setup();
    const [p] = await open(() => api.prompt({ title: 'Name this filter', label: 'Name' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await expect(p).resolves.toBeNull();
  });
});

describe('outside a provider', () => {
  it('throws a helpful error', () => {
    function Bad() {
      useConfirm();
      return null;
    }
    const err = console.error;
    console.error = () => {};
    try {
      expect(() => render(<Bad />)).toThrow(/DialogProvider/);
    } finally {
      console.error = err;
    }
  });
});
