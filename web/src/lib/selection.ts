import { useEffect } from 'react';
import type { Issue } from '@planner/shared';
import { createStore } from './store';

/** The ordered list of issues visible on the current page, plus the j/k selection. */
export const selection = createStore<{ issues: Issue[]; selectedId: number | null }>({
  issues: [],
  selectedId: null,
});

export function useSelectableIssues(issues: Issue[]) {
  useEffect(() => {
    selection.set((s) => ({
      issues,
      selectedId: issues.some((i) => i.id === s.selectedId) ? s.selectedId : null,
    }));
  }, [issues]);
  useEffect(() => () => selection.set({ issues: [], selectedId: null }), []);
}

export function moveSelection(delta: 1 | -1) {
  selection.set((s) => {
    if (s.issues.length === 0) return s;
    const idx = s.issues.findIndex((i) => i.id === s.selectedId);
    const next =
      idx === -1
        ? delta === 1
          ? 0
          : s.issues.length - 1
        : Math.min(Math.max(idx + delta, 0), s.issues.length - 1);
    const id = s.issues[next]!.id;
    queueMicrotask(() =>
      document.querySelector(`[data-issue-id="${id}"]`)?.scrollIntoView({ block: 'nearest' }),
    );
    return { ...s, selectedId: id };
  });
}

export const selectedIssue = () => {
  const s = selection.get();
  return s.issues.find((i) => i.id === s.selectedId) ?? null;
};

export const useIsSelected = (id: number) => selection.use((s) => s.selectedId === id);
