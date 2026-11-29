import { useRef, useState, type InputHTMLAttributes } from 'react';

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'onFocus' | 'onKeyDown'
> & {
  value: string;
  /** Called on blur/Enter with a changed draft. Return false to reject it and revert. */
  onCommit: (draft: string) => boolean | void;
};

/**
 * A text input that follows `value` while idle but keeps the user's draft while they're
 * editing, so a live refetch (ADR-011) never overwrites what they're typing. Commits on
 * blur or Enter; Escape reverts to the latest value.
 */
export function DraftInput({ value, onCommit, ...rest }: Props) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const [seen, setSeen] = useState(value);
  const reverting = useRef(false);

  if (!editing && seen !== value) {
    setSeen(value);
    setDraft(value);
  }

  return (
    <input
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={() => setEditing(true)}
      onBlur={() => {
        setEditing(false);
        // A value that arrived mid-edit is superseded by this commit (last write wins).
        setSeen(value);
        if (reverting.current) {
          reverting.current = false;
          return;
        }
        if (draft !== value && onCommit(draft) === false) setDraft(value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          reverting.current = true;
          setDraft(value);
          e.currentTarget.blur();
        }
      }}
    />
  );
}
