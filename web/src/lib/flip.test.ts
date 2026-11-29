import { describe, expect, it } from 'vitest';
import { changedIds } from './flip';

describe('changedIds (which cards really moved)', () => {
  it('flags a card that moved to another list', () => {
    expect(changedIds({ todo: [1, 2, 3], done: [9] }, { todo: [1, 3], done: [2, 9] })).toEqual([2]);
  });

  it('does not flag cards that only closed the gap', () => {
    expect(changedIds({ todo: [1, 2, 3, 4], done: [] }, { todo: [1, 3, 4], done: [] })).toEqual([]);
  });

  it('flags new cards', () => {
    expect(changedIds({ todo: [1, 2] }, { todo: [1, 5, 2] })).toEqual([5]);
  });

  it('flags only the card that was reordered within a list', () => {
    expect(changedIds({ todo: [1, 2, 3, 4] }, { todo: [4, 1, 2, 3] })).toEqual([4]);
  });

  it('flags nothing when nothing changed', () => {
    expect(changedIds({ a: [1, 2], b: [3] }, { a: [1, 2], b: [3] })).toEqual([]);
  });
});
