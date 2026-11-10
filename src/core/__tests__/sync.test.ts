import { cleanCode, cleanVault, CODE_BYTES, isCode, isEmptyDay, makeCode, mergeDays, partnerDays, showCode } from '../sync';
import type { DayLog } from '../types';

describe('merging two phones', () => {
  it('keeps the newer edit of each day and every day either phone has', () => {
    const a = [{ date: '2026-11-01', flow: 'heavy' as const, updatedAt: 10 }, { date: '2026-11-02', flow: 'medium' as const, updatedAt: 10 }];
    const b = [{ date: '2026-11-02', flow: 'light' as const, updatedAt: 20 }, { date: '2026-11-03', moods: ['calm'], updatedAt: 5 }];
    expect(mergeDays(a, b)).toEqual([a[0], b[0], b[1]]);
  });
  it('lets a cleared day win when it is newer', () => {
    const merged = mergeDays([{ date: '2026-11-01', flow: 'heavy', updatedAt: 1 }], [{ date: '2026-11-01', updatedAt: 2 }]);
    expect(isEmptyDay(merged[0])).toBe(true);
  });
});

describe('codes', () => {
  it('are sixteen easy to read characters', () => {
    const c = makeCode(new Uint8Array(Array.from({ length: CODE_BYTES }, (_, i) => (i * 17) % 256)));
    expect(c).toHaveLength(16);
    expect(isCode(c)).toBe(true);
    expect(c).not.toMatch(/[01OIL]/);
  });
  it('skip the bytes that would make some characters likelier than others', () => {
    // 248 and above don't divide evenly into 31 characters
    const bytes = new Uint8Array([255, 250, 248, ...Array(16).fill(0)]);
    expect(makeCode(bytes)).toBe('A'.repeat(16));
    expect(() => makeCode(new Uint8Array(20).fill(255))).toThrow();
  });
  it('are forgiving about spaces and case when typed', () => {
    expect(cleanCode('abcd efgh jkmn pqrs')).toBe('ABCDEFGHJKMNPQRS');
    expect(isCode('abcd efgh jkmn pqrs')).toBe(true);
    expect(isCode('ABCD EFGH JKMN PQR0')).toBe(false);
    expect(isCode('ABCD EFGH JKMN')).toBe(false);
    expect(showCode('ABCDEFGHJKMNPQRS')).toBe('ABCD EFGH JKMN PQRS');
  });
});

describe("her partner's copy", () => {
  it('holds her period days and nothing else she logged', () => {
    const days: DayLog[] = [
      { date: '2026-11-01', flow: 'heavy', symptoms: ['cramps'], sex: 'protected', note: 'private', updatedAt: 3 },
      { date: '2026-11-09', moods: ['low'], pregnancyTest: 'positive', updatedAt: 4 },
    ];
    expect(partnerDays(days)).toEqual([{ date: '2026-11-01', flow: 'heavy', updatedAt: 3 }]);
  });
  it('keeps the partner code only when it is one', () => {
    expect(cleanVault({ days: [], partnerCode: 'abcd efgh jkmn pqrs' }).partnerCode).toBe('ABCDEFGHJKMNPQRS');
    expect(cleanVault({ days: [], partnerCode: 'nope' }).partnerCode).toBeUndefined();
  });
});
