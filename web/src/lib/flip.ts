import type { Lists } from './dnd';

/** Board card motion for remote changes (ADR-011): FLIP glide + a brief highlight. */
export const GLIDE_MS = 250;
export const HIGHLIGHT_MS = 1500;

type Pos = { x: number; y: number };

/** Card positions relative to `root`, so page scrolling between updates isn't "movement". */
export function measure(root: HTMLElement): Map<number, Pos> {
  const base = root.getBoundingClientRect();
  const out = new Map<number, Pos>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-sortable-id]')) {
    const r = el.getBoundingClientRect();
    out.set(Number(el.dataset.sortableId), {
      x: r.left - base.left + root.scrollLeft,
      y: r.top - base.top + root.scrollTop,
    });
  }
  return out;
}

/** Indices of a longest increasing subsequence of `xs` (O(n²); lists are small). */
function lis(xs: number[]): Set<number> {
  const len = xs.map(() => 1);
  const prev = xs.map(() => -1);
  let best = -1;
  for (let i = 0; i < xs.length; i++) {
    for (let j = 0; j < i; j++) {
      if (xs[j]! < xs[i]! && len[j]! + 1 > len[i]!) {
        len[i] = len[j]! + 1;
        prev[i] = j;
      }
    }
    if (best < 0 || len[i]! > len[best]!) best = i;
  }
  const keep = new Set<number>();
  for (let i = best; i >= 0; i = prev[i]!) keep.add(i);
  return keep;
}

/**
 * Cards that really moved between `prev` and `next`: new cards, cards that changed list, and
 * cards that changed order within a list. Cards that merely closed a gap are not included.
 */
export function changedIds(prev: Lists, next: Lists): number[] {
  const where = new Map<number, [string, number]>();
  for (const [c, ids] of Object.entries(prev)) ids.forEach((id, i) => where.set(id, [c, i]));
  const out: number[] = [];
  for (const [c, ids] of Object.entries(next)) {
    const stayed = ids.filter((id) => where.get(id)?.[0] === c);
    const keep = lis(stayed.map((id) => where.get(id)![1]));
    const inOrder = new Set(stayed.filter((_, i) => keep.has(i)));
    for (const id of ids) if (!inOrder.has(id)) out.push(id);
  }
  return out;
}

/**
 * Glide every card from its `before` position to where it is now; highlight `moved`.
 * Returns the new positions, measured before any animation starts.
 */
export function playFlip(
  root: HTMLElement,
  before: Map<number, Pos>,
  moved: number[],
): Map<number, Pos> {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const after = measure(root);
  for (const el of root.querySelectorAll<HTMLElement>('[data-sortable-id]')) {
    const id = Number(el.dataset.sortableId);
    const b = before.get(id);
    const a = after.get(id);
    if (reduce || !b || !a || typeof el.animate !== 'function') continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
      duration: GLIDE_MS,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    });
  }
  for (const id of moved) {
    const el = root.querySelector(`[data-sortable-id="${id}"]`);
    if (!el) continue;
    el.setAttribute('data-live-moved', '');
    setTimeout(() => el.removeAttribute('data-live-moved'), HIGHLIGHT_MS);
  }
  return after;
}
