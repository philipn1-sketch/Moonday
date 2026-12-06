import { DAYS_BETWEEN_ASKS, loggedCount, reviewMilestone } from '../review';

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 2);
const installed = { installedAt: now - 10 * DAY };

describe('asking for a rating', () => {
  it('asks at the first milestone, once she has finished setting up', () => {
    expect(reviewMilestone(installed, 4, now, true, false)).toBeNull();
    expect(reviewMilestone(installed, 5, now, true, false)).toBe(5);
    expect(reviewMilestone(installed, 5, now, false, false)).toBeNull();
  });

  it('never asks in the first session or the first three days', () => {
    expect(reviewMilestone(installed, 5, now, true, true)).toBeNull();
    expect(reviewMilestone({ installedAt: now - 2 * DAY }, 5, now, true, false)).toBeNull();
    expect(reviewMilestone({ installedAt: now - 3 * DAY }, 5, now, true, false)).toBe(5);
    expect(reviewMilestone({}, 5, now, true, false)).toBeNull();
  });

  it('asks each milestone only once', () => {
    expect(reviewMilestone({ ...installed, reviewMilestone: 5, reviewLastAsk: now - 200 * DAY }, 12, now, true, false)).toBeNull();
    expect(reviewMilestone({ ...installed, reviewMilestone: 5, reviewLastAsk: now - 200 * DAY }, 20, now, true, false)).toBe(20);
  });

  it('waits 120 days between asks', () => {
    const state = { ...installed, reviewMilestone: 5, reviewLastAsk: now - (DAYS_BETWEEN_ASKS - 1) * DAY };
    expect(DAYS_BETWEEN_ASKS).toBe(120);
    expect(reviewMilestone(state, 60, now, true, false)).toBeNull();
    expect(reviewMilestone(state, 60, now + 2 * DAY, true, false)).toBe(50);
  });

  it('counts days with something logged, not cleared ones', () => {
    expect(loggedCount([
      { date: '2026-11-01', flow: 'medium' },
      { date: '2026-11-02', symptoms: ['cramps'] },
      { date: '2026-11-03', updatedAt: 5 },
      { date: '2026-11-04', symptoms: [] },
    ])).toBe(2);
  });
});
