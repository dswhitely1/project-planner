import { useEffect, useRef } from 'react';

export type HotkeyMap = Record<string, (e: KeyboardEvent) => void>;

export function isEditableTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

const SEQUENCE_TIMEOUT_MS = 1000;

/**
 * Global hotkeys. Keys are single characters ("c", "/", "?", ".") or names
 * ("Enter", "Escape"), or two-key sequences separated by a space ("g t").
 * Ignored while typing in an editable element, except "Escape", and ignored
 * entirely for keys from inside a <dialog>.
 * Modifier combos (ctrl/meta/alt) are never intercepted.
 */
export function useHotkeys(map: HotkeyMap) {
  const mapRef = useRef(map);
  useEffect(() => {
    mapRef.current = map;
  });

  useEffect(() => {
    let pending: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      // A dialog owns the keyboard while open; leaving Escape un-prevented lets the
      // browser turn it into the dialog's cancel event.
      if (e.target instanceof Element && e.target.closest('dialog')) return;
      const key = e.key;
      if (isEditableTarget(e.target) && key !== 'Escape') return;
      const handlers = mapRef.current;

      if (pending) {
        const seq = `${pending} ${key}`;
        pending = null;
        clearTimeout(timer);
        const h = handlers[seq];
        if (h) {
          e.preventDefault();
          h(e);
        }
        return;
      }
      if (Object.keys(handlers).some((k) => k.startsWith(`${key} `))) {
        pending = key;
        timer = setTimeout(() => (pending = null), SEQUENCE_TIMEOUT_MS);
        e.preventDefault();
        return;
      }
      const h = handlers[key];
      if (h) {
        e.preventDefault();
        h(e);
      }
    }

    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, []);
}
