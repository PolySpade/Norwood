/**
 * @jest-environment node
 */
import {
  isLocalDate,
  newId,
  now,
  resetIdGenerator,
  setIdGenerator,
  softDeleteValues,
  toLocalDate,
} from '@/db/helpers';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  resetIdGenerator();
});

describe('newId', () => {
  it('returns distinct lower-case v4 UUIDs', () => {
    const ids = Array.from({ length: 200 }, () => newId());
    for (const id of ids) expect(id).toMatch(UUID_V4);
    expect(new Set(ids).size).toBe(200);
  });

  it('uses an injected generator and lower-cases its output', () => {
    setIdGenerator(() => 'ABCDEF00-0000-4000-8000-000000000001');
    expect(newId()).toBe('abcdef00-0000-4000-8000-000000000001');
    resetIdGenerator();
    expect(newId()).toMatch(UUID_V4);
  });
});

describe('now', () => {
  it('is integer epoch milliseconds', () => {
    const before = Date.now();
    const value = now();
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(before);
    expect(value).toBeLessThanOrEqual(Date.now());
  });
});

describe('toLocalDate', () => {
  it('formats the local calendar day with zero padding', () => {
    expect(toLocalDate(new Date(2026, 0, 5, 9, 30))).toBe('2026-01-05');
    expect(toLocalDate(new Date(2026, 10, 27, 12, 0))).toBe('2026-11-27');
  });

  it('uses local time, not UTC, at both ends of the day', () => {
    expect(toLocalDate(new Date(2026, 11, 31, 23, 59, 59, 999))).toBe('2026-12-31');
    expect(toLocalDate(new Date(2027, 0, 1, 0, 0, 0, 0))).toBe('2027-01-01');
  });

  it('produces values isLocalDate accepts', () => {
    expect(isLocalDate(toLocalDate(new Date(2028, 1, 29)))).toBe(true);
  });
});

describe('isLocalDate', () => {
  it.each(['2026-11-27', '2028-02-29', '2026-01-01'])('accepts %s', (value) => {
    expect(isLocalDate(value)).toBe(true);
  });

  it.each(['2026-02-30', '2026-13-01', '2026-1-5', '27/11/2026', '', '2026-11-27T00:00:00Z'])(
    'rejects %p',
    (value) => {
      expect(isLocalDate(value)).toBe(false);
    }
  );
});

describe('softDeleteValues', () => {
  it('stamps deleted_at and updated_at with the same instant', () => {
    expect(softDeleteValues(1234)).toEqual({ deletedAt: 1234, updatedAt: 1234 });
    const stamped = softDeleteValues();
    expect(stamped.deletedAt).toBe(stamped.updatedAt);
  });
});
