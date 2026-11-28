/** Pure helpers for multi-container drag-and-drop (unit-tested). */
export type Lists = Record<string, number[]>;

export function findContainer(lists: Lists, id: number | string): string | undefined {
  if (typeof id === 'string' && id in lists) return id;
  return Object.keys(lists).find((k) => lists[k]!.includes(id as number));
}

/** Moves `id` to `toContainer` at `index` (clamped). Returns a new Lists. */
export function moveItem(lists: Lists, id: number, toContainer: string, index: number): Lists {
  const from = findContainer(lists, id);
  if (!from) return lists;
  const next: Lists = { ...lists, [from]: lists[from]!.filter((x) => x !== id) };
  const target = [...(next[toContainer] ?? [])];
  const i = Math.max(0, Math.min(index, target.length));
  target.splice(i, 0, id);
  next[toContainer] = target;
  return next;
}

export function neighbors(
  list: number[],
  id: number,
): { prevId: number | null; nextId: number | null } {
  const i = list.indexOf(id);
  return {
    prevId: i > 0 ? list[i - 1]! : null,
    nextId: i >= 0 && i < list.length - 1 ? list[i + 1]! : null,
  };
}

export interface MoveResult {
  id: number;
  toContainer: string;
  prevId: number | null;
  nextId: number | null;
}

/** Compares the original and final lists; returns the move to persist, or null if nothing changed. */
export function diffMove(original: Lists, final: Lists, id: number): MoveResult | null {
  const from = findContainer(original, id);
  const to = findContainer(final, id);
  if (!to) return null;
  const n = neighbors(final[to]!, id);
  if (from === to) {
    const before = neighbors(original[from]!, id);
    if (before.prevId === n.prevId && before.nextId === n.nextId) return null;
  }
  return { id, toContainer: to, ...n };
}
