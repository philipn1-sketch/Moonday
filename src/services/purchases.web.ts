// The web preview has no App Store; these stand ins keep the paywall working on screen, with the fallback prices.
import type { Offer, Owned, Product } from '../core/plus';

export type { Offer, Owned, Product, Trial } from '../core/plus';
export type BuyResult = 'bought' | 'pending' | 'cancelled' | 'failed';
export const PRODUCT_IDS: Record<Product, string> = { monthly: 'com.philipnader.moonday.plus.monthly', yearly: 'com.philipnader.moonday.plus.yearly' };
export const LIFETIME_ID = 'com.philipnader.moonday.plus.lifetime';
export const storeOffers = async (): Promise<Partial<Record<Product, Offer>>> => ({});
export const buy = async (_product: Product): Promise<BuyResult> => 'failed';
export const owned = async (): Promise<Owned | null> => {
  throw new Error('store unavailable');
};
export const restore = owned;
