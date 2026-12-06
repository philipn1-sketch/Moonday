import { isEmptyDay } from './sync';
import type { DayLog } from './types';

/**
 * When Moonday asks the store for a rating. Only ever at a good moment: just after a day is logged,
 * when the number of days logged reaches one of these counts. Never in the first session or the first
 * three days after install, at most once every 120 days, and only for a milestone not asked at before.
 * The store itself decides whether the prompt really shows.
 */
export const REVIEW_MILESTONES = [5, 20, 50, 100, 250, 500, 1000, 2000];
export const DAYS_BETWEEN_ASKS = 120;
export const DAYS_AFTER_INSTALL = 3;
const DAY = 86_400_000;

export interface ReviewState {
  /** The highest milestone already asked at. */
  reviewMilestone?: number;
  /** When Moonday last asked. */
  reviewLastAsk?: number;
  /** When Moonday first opened on this phone. */
  installedAt?: number;
}

/** Every day with something logged on it, on this phone. */
export function loggedCount(days: DayLog[]): number {
  return days.filter((d) => !isEmptyDay(d)).length;
}

/** The milestone to ask at now, or null when this is not the moment. */
export function reviewMilestone(state: ReviewState, logged: number, now: number, onboarded: boolean, firstSession: boolean): number | null {
  if (!onboarded || firstSession) return null;
  if (state.installedAt === undefined || now - state.installedAt < DAYS_AFTER_INSTALL * DAY) return null;
  const reached = REVIEW_MILESTONES.filter((m) => m <= logged).pop();
  if (reached === undefined || reached <= (state.reviewMilestone ?? 0)) return null;
  if (state.reviewLastAsk !== undefined && now - state.reviewLastAsk < DAYS_BETWEEN_ASKS * DAY) return null;
  return reached;
}
