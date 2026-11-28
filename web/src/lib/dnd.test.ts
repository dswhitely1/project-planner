import { describe, expect, it } from 'vitest';
import { diffMove, findContainer, moveItem, neighbors } from './dnd';

const lists = { a: [1, 2, 3], b: [4], c: [] as number[] };

describe('dnd helpers', () => {
  it('finds containers by item or container id', () => {
    expect(findContainer(lists, 2)).toBe('a');
    expect(findContainer(lists, 'c')).toBe('c');
    expect(findContainer(lists, 99)).toBeUndefined();
  });

  it('moves within and across containers, clamping the index', () => {
    expect(moveItem(lists, 3, 'a', 0).a).toEqual([3, 1, 2]);
    const across = moveItem(lists, 1, 'b', 5);
    expect(across.a).toEqual([2, 3]);
    expect(across.b).toEqual([4, 1]);
    expect(moveItem(lists, 1, 'c', 0).c).toEqual([1]);
    expect(lists.a).toEqual([1, 2, 3]); // immutable
  });

  it('computes neighbors at the ends', () => {
    expect(neighbors([1, 2, 3], 1)).toEqual({ prevId: null, nextId: 2 });
    expect(neighbors([1, 2, 3], 3)).toEqual({ prevId: 2, nextId: null });
    expect(neighbors([7], 7)).toEqual({ prevId: null, nextId: null });
  });

  it('diffs a move, or returns null for no-ops', () => {
    expect(diffMove(lists, lists, 2)).toBeNull();
    expect(diffMove(lists, moveItem(lists, 3, 'a', 0), 3)).toEqual({
      id: 3,
      toContainer: 'a',
      prevId: null,
      nextId: 1,
    });
    expect(diffMove(lists, moveItem(lists, 2, 'c', 0), 2)).toEqual({
      id: 2,
      toContainer: 'c',
      prevId: null,
      nextId: null,
    });
  });
});
