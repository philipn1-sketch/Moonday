import { t, tk, tn } from '../i18n';
import type { Settings } from './types';

/**
 * Moonday Plus. Everything she needs to track her period stays free: logging, predictions, the calendar,
 * the daily log and reminders. Plus adds the extras below, as a monthly or yearly subscription. The yearly
 * plan starts with a free week, given by the App Store.
 */
export type PlusFeature = 'insights' | 'modes' | 'sharing' | 'widgets';

export const PLUS_FEATURES: { id: PlusFeature; title: string; line: string }[] = [
  { id: 'insights', title: tk('Insights and doctor report'), line: tk('Cycle charts, symptoms by phase, and a one page PDF to share with your doctor.') },
  { id: 'modes', title: tk('Conceiving and pregnancy'), line: tk('Your chance of conceiving each day, and your pregnancy week by week.') },
  { id: 'sharing', title: tk('Partner sharing and backup'), line: tk('Let your partner see your phase and next period, and keep a private, encrypted backup.') },
  { id: 'widgets', title: tk('Widgets and Apple Watch'), line: tk('Your cycle day and next period on your home screen, lock screen and wrist.') },
];

/** The plans on sale. */
export type Product = 'monthly' | 'yearly';
/** What she can own: a plan, or Plus for life, bought before it was retired and kept for good. */
export type Owned = Product | 'lifetime';

/** A free trial: so many days, weeks or months. */
export interface Trial {
  unit: 'day' | 'week' | 'month' | 'year';
  n: number;
}
/** A plan as the store offers it to her: its price, and the free trial she can still have, if any. */
export interface Offer {
  price: string;
  trial: Trial | null;
}

/**
 * Shown until the App Store's own prices arrive (and on Android until Google Play billing is added):
 * the US prices, with the free week the yearly plan is set up with.
 */
export const FALLBACK_OFFERS: Record<Product, Offer> = {
  monthly: { price: 'US$1.99', trial: null },
  yearly: { price: 'US$14.99', trial: { unit: 'week', n: 1 } },
};

const UNITS = ['day', 'week', 'month', 'year'] as const;
const unitOf = (u: unknown): Trial['unit'] | null => (UNITS.includes(u as Trial['unit']) ? (u as Trial['unit']) : null);

/**
 * The free trial in a store product, if it has one. Reads the list of offers first, then the older
 * introductory price fields.
 */
export function trialFrom(p: Record<string, unknown>): Trial | null {
  type O = { type?: string; paymentMode?: string | null; period?: { unit?: string; value?: number } | null; periodCount?: number | null };
  const offers = (p.subscriptionOffers as O[] | null | undefined) ?? [];
  const intro = offers.find((o) => o.type === 'introductory' && o.paymentMode === 'free-trial');
  if (intro?.period) {
    const unit = unitOf(intro.period.unit);
    const n = (intro.period.value ?? 1) * (intro.periodCount ?? 1);
    if (unit && n > 0) return { unit, n };
  }
  if (p.introductoryPricePaymentModeIOS === 'free-trial') {
    const unit = unitOf(p.introductoryPriceSubscriptionPeriodIOS);
    const n = Number(p.introductoryPriceNumberOfPeriodsIOS ?? 1) || 1;
    if (unit) return { unit, n };
  }
  return null;
}

/** "1 week", "3 days", in her language. */
export function trialLength(trial: Trial): string {
  const { n } = trial;
  switch (trial.unit) {
    case 'day': return tn('{n} day', '{n} days', n);
    case 'week': return tn('{n} week', '{n} weeks', n);
    case 'month': return tn('{n} month', '{n} months', n);
    default: return tn('{n} year', '{n} years', n);
  }
}

/** "A$22.99 a year". */
export const renewal = (product: Product, price: string): string =>
  (product === 'yearly' ? t('{price} a year', { price }) : t('{price} a month', { price }));

/** What she pays and when, for the plan's card: "Free for 1 week, then A$22.99 a year", or "A$2.99 a month". */
export function offerLine(product: Product, offer: Offer): string {
  const after = renewal(product, offer.price);
  return offer.trial ? t('Free for {length}, then {after}', { length: trialLength(offer.trial), after }) : after;
}

export function hasPlus(s: Settings): boolean {
  return !!s.plus?.owned;
}

export function plusStatus(s: Settings): string {
  if (s.plus?.owned === 'lifetime') return t('You have Moonday Plus for life.');
  if (s.plus?.owned) return t('You have Moonday Plus.');
  return t('Period tracking, predictions, the calendar and reminders are always free.');
}
