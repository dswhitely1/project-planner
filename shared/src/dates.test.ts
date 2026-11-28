import { describe, expect, it } from 'vitest';
import { addDays, toLocalDate } from './dates';
import { zLocalDate } from './schemas/common';

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('toLocalDate', () => {
  it('formats local components', () => {
    expect(toLocalDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('zLocalDate', () => {
  it('accepts valid and rejects invalid dates', () => {
    expect(zLocalDate.safeParse('2028-02-29').success).toBe(true);
    expect(zLocalDate.safeParse('2026-02-29').success).toBe(false);
    expect(zLocalDate.safeParse('2026-13-01').success).toBe(false);
    expect(zLocalDate.safeParse('2026-1-01').success).toBe(false);
  });
});
