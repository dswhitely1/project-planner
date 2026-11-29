import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import { DialogContext, type ConfirmOptions, type DialogApi, type PromptOptions } from './context';
import { PromptDialog } from './PromptDialog';

type Request =
  | { id: number; kind: 'confirm'; opts: ConfirmOptions; resolve: (ok: boolean) => void }
  | { id: number; kind: 'prompt'; opts: PromptOptions; resolve: (value: string | null) => void };

type NewRequest =
  | Omit<Extract<Request, { kind: 'confirm' }>, 'id'>
  | Omit<Extract<Request, { kind: 'prompt' }>, 'id'>;

/** Renders confirm/prompt dialogs one at a time; later requests wait in a FIFO queue. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Request[]>([]);
  const nextId = useRef(0);
  // Element focused when the first dialog opened; focus returns there once the queue empties.
  const returnFocus = useRef<HTMLElement | null>(null);
  const pending = useRef(0);

  const enqueue = useCallback((req: NewRequest) => {
    if (pending.current++ === 0) {
      returnFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    setQueue((q) => [...q, { ...req, id: nextId.current++ } as Request]);
  }, []);

  const api = useMemo<DialogApi>(
    () => ({
      confirm: (opts) => new Promise((resolve) => enqueue({ kind: 'confirm', opts, resolve })),
      prompt: (opts) => new Promise((resolve) => enqueue({ kind: 'prompt', opts, resolve })),
    }),
    [enqueue],
  );

  const current = queue[0];
  const settled = useRef(new Set<number>());
  const settle = useCallback((req: Request, value: boolean | string | null) => {
    // Guard against double settles (e.g. a click and Esc in the same tick).
    if (settled.current.has(req.id)) return;
    settled.current.add(req.id);
    pending.current--;
    setQueue((q) => q.filter((r) => r.id !== req.id));
    (req.resolve as (v: typeof value) => void)(value);
  }, []);

  useEffect(() => {
    if (current || pending.current > 0) return;
    const el = returnFocus.current;
    returnFocus.current = null;
    if (el?.isConnected) el.focus();
  }, [current]);

  return (
    <DialogContext.Provider value={api}>
      {children}
      {current?.kind === 'confirm' && (
        <ConfirmDialog
          key={current.id}
          opts={current.opts}
          onResult={(ok) => settle(current, ok)}
        />
      )}
      {current?.kind === 'prompt' && (
        <PromptDialog key={current.id} opts={current.opts} onResult={(v) => settle(current, v)} />
      )}
    </DialogContext.Provider>
  );
}
