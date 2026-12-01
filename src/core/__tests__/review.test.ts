import { DAYS_BETWEEN_ASKS, loggedCount, reviewMilestone } from '../review';

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 2);

describe('asking for a rating', () => {
  it('asks at the first milestone, once she has finished setting up', () => {
    expect(reviewMilestone({}, 4, now, true)).toBeNull();
    expect(reviewMilestone({}, 5, now, true)).toBe(5);
    expect(reviewMilestone({}, 5, now, false)).toBeNull();
  });

  it('asks each milestone only once', () => {
    expect(reviewMilestone({ reviewMilestone: 5, reviewLastAsk: now - 30 * DAY }, 12, now, true)).toBeNull();
    expect(reviewMilestone({ reviewMilestone: 5, reviewLastAsk: now - 30 * DAY }, 20, now, true)).toBe(20);
  });

  it('waits ten days between asks', () => {
    const state = { reviewMilestone: 5, reviewLastAsk: now - (DAYS_BETWEEN_ASKS - 1) * DAY };
    expect(reviewMilestone(state, 60, now, true)).toBeNull();
    expect(reviewMilestone(state, 60, now + 2 * DAY, true)).toBe(50);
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
