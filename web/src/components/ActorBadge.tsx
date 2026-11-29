/** Who made a change or wrote a comment (ADR-009/010): "user" → You, "claude" → Claude. */
export function actorLabel(actor: string): string {
  if (actor === 'user') return 'You';
  if (actor === 'claude') return 'Claude';
  return actor;
}

export function ActorBadge({ actor }: { actor: string }) {
  const isClaude = actor === 'claude';
  return (
    <span
      className={`shrink-0 rounded px-1 text-[10px] font-semibold uppercase ${
        isClaude
          ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300'
          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      }`}
    >
      {actorLabel(actor)}
    </span>
  );
}
