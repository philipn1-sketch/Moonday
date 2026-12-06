import {
  fetchProducts, finishTransaction, getAvailablePurchases, initConnection, isEligibleForIntroOfferIOS, isUserCancelledError,
  purchaseErrorListener, purchaseUpdatedListener, requestPurchase, restorePurchases, type Purchase,
} from 'expo-iap';

import { trialFrom, type Offer, type Owned, type Product } from '../core/plus';

export type { Offer, Owned, Product, Trial } from '../core/plus';
export type BuyResult = 'bought' | 'pending' | 'cancelled' | 'failed';

/**
 * Buying Moonday Plus through Apple's own in-app purchases: a monthly or a yearly subscription in one
 * subscription group, both with Family Sharing on. The App Store says which plan has a free trial and whether
 * she can still have it. Plus for life is no longer sold, but anyone who bought it keeps Plus.
 */
export const PRODUCT_IDS: Record<Product, string> = {
  monthly: 'com.philipnader.moonday.plus.monthly',
  yearly: 'com.philipnader.moonday.plus.yearly',
};
/** No longer sold: only checked, so anyone who bought it keeps Plus for life. */
export const LIFETIME_ID = 'com.philipnader.moonday.plus.lifetime';
const productFor = (id: string): Product | null => (id === PRODUCT_IDS.yearly ? 'yearly' : id === PRODUCT_IDS.monthly ? 'monthly' : null);

let connecting: Promise<boolean> | null = null;
function connect(): Promise<boolean> {
  connecting ??= initConnection().then(
    () => true,
    () => {
      connecting = null;
      return false;
    },
  );
  return connecting;
}

/**
 * The App Store's own price for each plan in her country, such as "A$22.99", and the free trial it starts
 * with for her right now (none when she already had one in this group). Empty when the store can't be reached.
 */
export async function storeOffers(): Promise<Partial<Record<Product, Offer>>> {
  if (!(await connect())) return {};
  try {
    const subs = (await fetchProducts({ skus: Object.values(PRODUCT_IDS), type: 'subs' })) ?? [];
    const out: Partial<Record<Product, Offer>> = {};
    const eligible = new Map<string, boolean>();
    for (const p of subs) {
      const k = productFor(p.id);
      if (!k) continue;
      let trial = trialFrom(p as unknown as Record<string, unknown>);
      const group = (p as { subscriptionGroupIdIOS?: string | null }).subscriptionGroupIdIOS;
      if (trial && group) {
        // when the check itself fails, the trial still shows: StoreKit only applies it if she is eligible
        if (!eligible.has(group)) eligible.set(group, await isEligibleForIntroOfferIOS(group).catch(() => true));
        if (!eligible.get(group)) trial = null;
      }
      out[k] = { price: p.displayPrice, trial };
    }
    return out;
  } catch {
    return {};
  }
}

/** Opens Apple's purchase sheet and waits for the answer. */
export async function buy(product: Product): Promise<BuyResult> {
  if (!(await connect())) return 'failed';
  const sku = PRODUCT_IDS[product];
  return new Promise<BuyResult>((resolve) => {
    let done = false;
    const finish = (r: BuyResult) => {
      if (done) return;
      done = true;
      ok.remove();
      bad.remove();
      resolve(r);
    };
    const ok = purchaseUpdatedListener((p: Purchase) => {
      if (p.productId !== sku) return;
      // Ask to Buy: a parent has to approve it first; it arrives later and is picked up on the next launch
      if (p.purchaseState === 'pending') return finish('pending');
      finishTransaction({ purchase: p, isConsumable: false }).catch(() => {});
      finish('bought');
    });
    const bad = purchaseErrorListener((e) => finish(isUserCancelledError(e) ? 'cancelled' : 'failed'));
    requestPurchase({ request: { apple: { sku } }, type: 'subs' })
      // the store can answer with nothing and send no event (Ask to Buy): a moment for a late event, then stop waiting
      .then((r) => { if (!r) setTimeout(() => finish('pending'), 3_000); })
      .catch((e: unknown) => finish(isUserCancelledError(e) ? 'cancelled' : 'failed'));
  });
}

/**
 * What this Apple ID owns right now: Plus for life (bought before it was retired), an active yearly or monthly
 * subscription, or nothing (null). Throws when the store can't be reached, so a phone that is offline never
 * loses Plus by mistake.
 */
export async function owned(): Promise<Owned | null> {
  if (!(await connect())) throw new Error('store unavailable');
  const purchases = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
  const ids = new Set((purchases ?? []).map((p) => p.productId));
  if (ids.has(LIFETIME_ID)) return 'lifetime';
  if (ids.has(PRODUCT_IDS.yearly)) return 'yearly';
  if (ids.has(PRODUCT_IDS.monthly)) return 'monthly';
  return null;
}

/** Restore purchases: asks the App Store again, then reports what this Apple ID owns. */
export async function restore(): Promise<Owned | null> {
  if (!(await connect())) throw new Error('store unavailable');
  await restorePurchases();
  return owned();
}
