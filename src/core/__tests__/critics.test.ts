import { phaseOn, predict } from '../cycle';
import { addDays } from '../days';
import { glanceDays } from '../glance';
import { cleanVault, mergeDays } from '../sync';
import { DEFAULT_SETTINGS, type DayLog, type Flow } from '../types';

const USUAL = { usualCycle: 28, usualPeriod: 5 };
const bleed = (starts: string[], len = 5, flow: Flow = 'medium'): DayLog[] =>
  starts.flatMap((s) => Array.from({ length: len }, (_, i) => ({ date: addDays(s, i), flow })));

describe('what the first round of critics found', () => {
  it('ignores a day logged in the future when predicting today', () => {
    const logs = [...bleed(['2026-09-01']), { date: '2026-10-20', flow: 'medium' as const }];
    const p = predict(logs, USUAL, '2026-09-10');
    expect(p.stats.cycles).toEqual([]);
    expect(p.nextPeriod?.start).toBe('2026-09-29');
  });

  it('does not let the first day of a new period shorten her usual period', () => {
    const logs = [...bleed(['2026-08-04', '2026-09-01', '2026-09-29']), { date: '2026-10-27', flow: 'medium' as const }];
    expect(predict(logs, USUAL, '2026-10-27').stats.avgPeriod).toBe(5);
  });

  it('still counts her as on her period the day after a logged day, before she logs', () => {
    const logs: DayLog[] = [{ date: '2026-09-01', flow: 'medium' }];
    expect(predict(logs, USUAL, '2026-09-02').inPeriod).toBe(true);
    // but not once a whole day has gone by unlogged, or past her usual length
    expect(predict(logs, USUAL, '2026-09-03').inPeriod).toBe(false);
    expect(predict(bleed(['2026-09-01']), USUAL, '2026-09-06').inPeriod).toBe(false);
  });

  it('takes her word for it once she has said today is not a period day', () => {
    const logs: DayLog[] = [{ date: '2026-09-01', flow: 'medium' }, { date: '2026-09-02', updatedAt: 2 }];
    expect(predict(logs, USUAL, '2026-09-02').inPeriod).toBe(false);
  });

  it('does not call spotting near ovulation a period day', () => {
    const logs: DayLog[] = [...bleed(['2026-09-01']), { date: '2026-09-12', flow: 'spotting' }];
    const p = predict(logs, USUAL, '2026-09-12');
    expect(p.inPeriod).toBe(false);
    expect(p.phase).toBe('fertile');
  });

  it('reads a past day from the cycle as it turned out, so the end of a long cycle is luteal, not late', () => {
    const logs = bleed(['2026-06-01', '2026-07-02', '2026-07-30', '2026-08-27', '2026-09-24']);
    expect(phaseOn(logs, USUAL, '2026-07-01')).toBe('luteal');
    expect(phaseOn(logs, USUAL, '2026-06-02')).toBe('period');
    expect(phaseOn(logs, USUAL, '2026-05-01')).toBeNull();
  });

  it('gives the widget a month of days', () => {
    const g = glanceDays(bleed(['2026-09-01']), DEFAULT_SETTINGS, '2026-09-10');
    expect(g).toHaveLength(30);
    expect(g[29].day).toBe('2026-10-09');
  });
});

describe('a backup is only trusted as far as its shape', () => {
  it('drops what is not a day and keeps what is', () => {
    const v = cleanVault({ days: [{ date: '2026-11-01', flow: 'heavy', updatedAt: 5 }, { date: 'x' }, null, 7], shared: { name: 'Emma', goal: 'nonsense', usualCycle: 400 }, sharedAt: 9 }, 1000);
    expect(v.days).toEqual([{ date: '2026-11-01', flow: 'heavy', updatedAt: 5 }]);
    expect(v.shared).toEqual({ name: 'Emma' });
  });
  it('never lets an edit from the future beat her real ones for good', () => {
    const forged = cleanVault({ days: [{ date: '2026-11-01', updatedAt: Number.MAX_SAFE_INTEGER }] }, 1000).days;
    const mine: DayLog[] = [{ date: '2026-11-01', flow: 'heavy', updatedAt: 2000 }];
    expect(mergeDays(mine, forged)[0].flow).toBe('heavy');
  });
  it('survives a backup that is not an object at all', () => {
    expect(cleanVault('garbage').days).toEqual([]);
  });
});
