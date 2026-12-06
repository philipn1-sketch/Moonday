import { setLanguageForTests } from '../../i18n';
import { FALLBACK_OFFERS, hasPlus, offerLine, trialFrom } from '../plus';
import { DEFAULT_SETTINGS } from '../types';

describe('Moonday Plus', () => {
  afterEach(() => setLanguageForTests('en'));

  it('is on once bought, and for life for anyone who bought it before', () => {
    expect(hasPlus(DEFAULT_SETTINGS)).toBe(false);
    expect(hasPlus({ ...DEFAULT_SETTINGS, plus: { owned: 'yearly' } })).toBe(true);
    expect(hasPlus({ ...DEFAULT_SETTINGS, plus: { owned: 'lifetime' } })).toBe(true);
  });

  it('says the free trial and the price after it', () => {
    expect(offerLine('yearly', FALLBACK_OFFERS.yearly)).toBe('Free for 1 week, then US$14.99 a year');
    expect(offerLine('monthly', FALLBACK_OFFERS.monthly)).toBe('US$1.99 a month');
    expect(offerLine('monthly', { price: 'A$2.99', trial: { unit: 'day', n: 7 } })).toBe('Free for 7 days, then A$2.99 a month');
    setLanguageForTests('de');
    expect(offerLine('yearly', { price: '14,99 €', trial: { unit: 'week', n: 1 } })).toContain('14,99 €');
  });

  it('reads the free trial from the store product', () => {
    expect(trialFrom({ subscriptionOffers: [{ type: 'introductory', paymentMode: 'free-trial', period: { unit: 'week', value: 1 }, periodCount: 1 }] }))
      .toEqual({ unit: 'week', n: 1 });
    expect(trialFrom({ subscriptionOffers: [], introductoryPricePaymentModeIOS: 'free-trial', introductoryPriceSubscriptionPeriodIOS: 'day', introductoryPriceNumberOfPeriodsIOS: '7' }))
      .toEqual({ unit: 'day', n: 7 });
    expect(trialFrom({ subscriptionOffers: [{ type: 'introductory', paymentMode: 'pay-as-you-go', period: { unit: 'month', value: 1 } }] })).toBeNull();
    expect(trialFrom({ introductoryPricePaymentModeIOS: 'empty' })).toBeNull();
  });
});
