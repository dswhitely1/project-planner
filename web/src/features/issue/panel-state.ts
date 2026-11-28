import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';

/** The issue panel is driven by the `?issue=KEY` search param on any route. */
export function useIssuePanel() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { issue?: string };
  const open = useCallback(
    (key: string) =>
      void navigate({
        to: '.',
        search: (prev: Record<string, unknown>) => ({ ...prev, issue: key }),
      }),
    [navigate],
  );
  const close = useCallback(
    () =>
      void navigate({
        to: '.',
        search: (prev: Record<string, unknown>) => {
          const { issue: _drop, ...rest } = prev;
          return rest;
        },
      }),
    [navigate],
  );
  return { openKey: search.issue, open, close };
}
