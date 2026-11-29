import { useEffect, useRef } from 'react';
import { Modal } from '../Modal';
import type { ConfirmOptions } from './context';

export function ConfirmDialog({
  opts,
  onResult,
}: {
  opts: ConfirmOptions;
  onResult: (ok: boolean) => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Runs after Modal's showModal() effect (child effects run first), so this focus wins.
  useEffect(() => {
    (opts.danger ? cancelRef : confirmRef).current?.focus();
  }, [opts]);

  return (
    <Modal open title={opts.title} onClose={() => onResult(false)}>
      {opts.message && (
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">{opts.message}</p>
      )}
      <div className="flex justify-end gap-2">
        <button ref={cancelRef} type="button" className="btn" onClick={() => onResult(false)}>
          {opts.cancelLabel ?? 'Cancel'}
        </button>
        <button
          ref={confirmRef}
          type="button"
          className={opts.danger ? 'btn-danger' : 'btn-primary'}
          onClick={() => onResult(true)}
        >
          {opts.confirmLabel ?? 'OK'}
        </button>
      </div>
    </Modal>
  );
}
