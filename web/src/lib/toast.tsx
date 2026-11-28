import { ApiError } from './api';
import { createStore } from './store';

interface Toast {
  id: number;
  kind: 'error' | 'info';
  message: string;
}
const toasts = createStore<Toast[]>([]);
let nextId = 1;

export function toast(message: string, kind: Toast['kind'] = 'info') {
  const id = nextId++;
  toasts.set((ts) => [...ts, { id, kind, message }]);
  setTimeout(() => toasts.set((ts) => ts.filter((t) => t.id !== id)), 5000);
}

export function toastError(err: unknown) {
  toast(
    err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong',
    'error',
  );
}

export function Toasts() {
  const list = toasts.use((s) => s);
  return (
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2"
      role="status"
    >
      {list.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-md px-3 py-2 text-sm shadow-lg ${
            t.kind === 'error' ? 'bg-red-600 text-white' : 'bg-slate-800 text-white'
          }`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
