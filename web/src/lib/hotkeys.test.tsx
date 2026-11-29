import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useHotkeys, type HotkeyMap } from './hotkeys';

function Harness({ map }: { map: HotkeyMap }) {
  useHotkeys(map);
  return (
    <div>
      <input aria-label="field" />
      <textarea aria-label="area" />
    </div>
  );
}

describe('useHotkeys', () => {
  it('fires single keys and sequences', async () => {
    const c = vi.fn();
    const gt = vi.fn();
    render(<Harness map={{ c, 'g t': gt }} />);
    await userEvent.keyboard('c');
    await userEvent.keyboard('gt');
    expect(c).toHaveBeenCalledTimes(1);
    expect(gt).toHaveBeenCalledTimes(1);
  });

  it('does not fire while typing in inputs, except Escape', async () => {
    const c = vi.fn();
    const esc = vi.fn();
    const { getByLabelText } = render(<Harness map={{ c, Escape: esc }} />);
    await userEvent.click(getByLabelText('field'));
    await userEvent.keyboard('c{Escape}');
    await userEvent.click(getByLabelText('area'));
    await userEvent.keyboard('c');
    expect(c).not.toHaveBeenCalled();
    expect(esc).toHaveBeenCalledTimes(1);
  });

  it('ignores keys from inside a dialog and leaves Escape to it (PLAN-4)', async () => {
    const c = vi.fn();
    const esc = vi.fn();
    const { getByRole } = render(
      <>
        <Harness map={{ c, Escape: esc }} />
        <dialog open aria-label="Confirm">
          <button>Cancel</button>
        </dialog>
      </>,
    );
    getByRole('button', { name: 'Cancel' }).focus();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    getByRole('button', { name: 'Cancel' }).dispatchEvent(escape);
    await userEvent.keyboard('c');
    expect(esc).not.toHaveBeenCalled();
    expect(c).not.toHaveBeenCalled();
    // Not default-prevented, so the browser still turns Esc into the dialog's cancel event.
    expect(escape.defaultPrevented).toBe(false);
  });

  it('ignores modifier combos', async () => {
    const c = vi.fn();
    render(<Harness map={{ c }} />);
    await userEvent.keyboard('{Meta>}c{/Meta}');
    expect(c).not.toHaveBeenCalled();
  });

  it('a non-matching second key cancels the sequence', async () => {
    const gt = vi.fn();
    const t = vi.fn();
    render(<Harness map={{ 'g t': gt, t }} />);
    await userEvent.keyboard('gx');
    await userEvent.keyboard('t');
    expect(gt).not.toHaveBeenCalled();
    expect(t).toHaveBeenCalledTimes(1);
  });
});
