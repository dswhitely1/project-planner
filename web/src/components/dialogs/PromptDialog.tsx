import { useEffect, useId, useRef, useState } from 'react';
import { Modal } from '../Modal';
import type { PromptOptions } from './context';

export function PromptDialog({
  opts,
  onResult,
}: {
  opts: PromptOptions;
  onResult: (value: string | null) => void;
}) {
  const [value, setValue] = useState(opts.initialValue ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const trimmed = value.trim();
  // Runs after Modal's showModal() effect (child effects run first), so this focus wins.
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [opts]);

  return (
    <Modal open title={opts.title} onClose={() => onResult(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed) onResult(trimmed);
        }}
      >
        <label htmlFor={id} className="mb-1 block text-sm font-medium">
          {opts.label}
        </label>
        <input
          id={id}
          ref={inputRef}
          className="input mb-4 w-full"
          value={value}
          placeholder={opts.placeholder}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => onResult(null)}>
            {opts.cancelLabel ?? 'Cancel'}
          </button>
          <button type="submit" className="btn-primary" disabled={!trimmed}>
            {opts.confirmLabel ?? 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
