import { PROJECT_KEY_RE } from '@planner/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { api } from '../../lib/api';
import { lastProjectId } from '../../lib/prefs';
import { toastError } from '../../lib/toast';

const suggestKey = (name: string) =>
  name
    .replace(/[^a-zA-Z ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 10) || '';

export function NewProjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [color, setColor] = useState('#4f46e5');
  const effectiveKey = keyTouched
    ? key
    : (() => {
        const k = suggestKey(name);
        return k.length >= 2
          ? k
          : name
              .replace(/[^a-zA-Z]/g, '')
              .toUpperCase()
              .slice(0, 4);
      })();
  const valid = PROJECT_KEY_RE.test(effectiveKey) && name.trim().length > 0;
  const create = useMutation({
    mutationFn: () => api.projects.create({ key: effectiveKey, name: name.trim(), color }),
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ['projects'] });
      void qc.invalidateQueries({ queryKey: ['statuses'] });
      lastProjectId.set(p.id);
      setName('');
      setKey('');
      setKeyTouched(false);
      onClose();
      void navigate({ to: '/p/$key', params: { key: p.key } });
    },
    onError: toastError,
  });
  return (
    <Modal open={open} onClose={onClose} title="New project">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) create.mutate();
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          Name
          <input
            className="input"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Key{' '}
          <span className="text-xs text-slate-500">
            2–10 letters, used in issue keys (e.g. HOME-12). Can’t be changed later.
          </span>
          <input
            className="input font-mono uppercase"
            value={effectiveKey}
            onChange={(e) => {
              setKeyTouched(true);
              setKey(
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z]/g, '')
                  .slice(0, 10),
              );
            }}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          Color <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!valid || create.isPending}>
            Create project
          </button>
        </div>
      </form>
    </Modal>
  );
}
