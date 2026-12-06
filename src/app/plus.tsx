import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { PillButton, PrimaryButton, QuietButton, Screen, T, TopBar } from '../components/ui';
import {
  FALLBACK_OFFERS, offerLine, PLUS_FEATURES, plusStatus, renewal, trialLength, type Offer, type Owned, type PlusFeature, type Product,
} from '../core/plus';
import { PRIVACY_URL, TERMS_URL } from '../config';
import { buy, restore, storeOffers } from '../services/purchases';
import { useApp } from '../state/AppState';
import { usePalette } from '../state/theme';
import { radius, space, type, wash } from '../theme';
import { t } from '../i18n';

const PLANS: Product[] = ['yearly', 'monthly'];

/** What Moonday Plus adds, and how to get it. The feature she tapped comes first. */
export default function Plus() {
  const { feature } = useLocalSearchParams<{ feature?: string }>();
  const { settings, updateSettings } = useApp();
  const p = usePalette();
  const { height } = useWindowDimensions();
  const [product, setProduct] = useState<Product>('yearly');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // the App Store's own prices and free trials for her; the US prices show until they arrive
  const [offers, setOffers] = useState<Partial<Record<Product, Offer>>>({});
  useEffect(() => {
    storeOffers().then(setOffers).catch(() => {});
  }, []);
  const offer = (k: Product): Offer => offers[k] ?? FALLBACK_OFFERS[k];
  const chosen = offer(product);
  const owned = settings.plus?.owned !== undefined;

  const first = PLUS_FEATURES.find((f) => f.id === (feature as PlusFeature));
  const list = first ? [first, ...PLUS_FEATURES.filter((f) => f !== first)] : PLUS_FEATURES;

  const unlock = (what: Owned) => updateSettings({ plus: { ...settings.plus, owned: what } });
  const onBuy = async () => {
    setMessage(null);
    setBusy(true);
    const r = await buy(product);
    setBusy(false);
    if (r === 'bought') {
      unlock(product);
      router.back();
    } else if (r === 'pending') setMessage(t('Waiting for approval. Moonday Plus turns on as soon as it is approved.'));
    else if (r === 'failed') setMessage(t("The App Store couldn't finish that. Nothing was charged; please try again."));
  };
  const onRestore = async () => {
    setMessage(null);
    try {
      const r = await restore();
      if (r) unlock(r);
      setMessage(r ? t('Moonday Plus is back on this phone.') : t('No earlier purchase was found for this Apple ID.'));
    } catch {
      setMessage(t("Couldn't reach the App Store. Check the connection and try again."));
    }
  };

  // the plan's name, its length and price, the free trial and how to cancel, all right by the buy button
  const title = (k: Product) => (k === 'yearly' ? t('Moonday Plus Yearly') : t('Moonday Plus Monthly'));
  const after = renewal(product, chosen.price);
  const terms = chosen.trial
    ? t('{plan}: free for {length}, then {after}. Renews automatically until you cancel. Nothing is charged until the free trial ends.', { plan: title(product), length: trialLength(chosen.trial), after })
    : t('{plan}: {after}, charged today. Renews automatically until you cancel.', { plan: title(product), after });
  const cancel = Platform.OS === 'android'
    ? t('Cancel any time in Google Play, Subscriptions, at least a day before it renews.')
    : t('Cancel any time in Settings at least a day before it renews: Settings, your name, Subscriptions.');

  // on a short window (a phone on its side) the plans scroll with the rest, so the list never gets squeezed out
  const short = height < 600;
  const buying = !owned && (
    <View style={[styles.bottom, short && { paddingHorizontal: 0 }]}>
      <View style={{ gap: space.s }} accessibilityRole="radiogroup" accessibilityLabel={t('Choose how to pay')}>
        {PLANS.map((k) => {
          const on = product === k;
          return (
            <Pressable
              key={k}
              testID={`plus-${k}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => setProduct(k)}
              style={[styles.option, { backgroundColor: on ? wash(p.accent, '26') : p.surface, borderColor: on ? p.accent : 'transparent' }]}
            >
              <T style={type.body}>{title(k)}</T>
              <T tone={on ? undefined : 'muted'} style={type.label}>{offerLine(k, offer(k))}</T>
            </Pressable>
          );
        })}
      </View>
      {message && <T accessibilityLiveRegion="polite" style={[type.label, { textAlign: 'center' }]}>{message}</T>}
      <PrimaryButton
        label={busy ? t('Opening the App Store')
          : chosen.trial ? t('Try it free for {length}', { length: trialLength(chosen.trial) })
          : t('Subscribe for {after}', { after })}
        onPress={busy ? () => {} : onBuy}
        testID="plus-buy"
      />
      <T style={[type.small, { textAlign: 'center' }]} testID="plus-terms-line">{terms}</T>
      <T tone="muted" style={[type.small, { textAlign: 'center' }]}>{cancel}</T>
      <View style={styles.links}>
        <QuietButton label={t('Restore')} onPress={onRestore} testID="plus-restore" />
        <QuietButton label={t('Terms of Use')} onPress={() => Linking.openURL(TERMS_URL)} testID="plus-terms" />
        <QuietButton label={t('Privacy Policy')} onPress={() => Linking.openURL(PRIVACY_URL)} testID="plus-privacy" />
      </View>
    </View>
  );

  return (
    <Screen>
      <TopBar left={<PillButton label={t('Close')} onPress={() => router.back()} testID="plus-close" />} title={t('Moonday Plus')} />
      <ScrollView contentContainerStyle={styles.body}>
        <T tone="muted" style={type.body}>{plusStatus(settings)}</T>
        {owned && <T tone="muted" style={type.label}>{t('Period tracking, predictions, the calendar and reminders are always free.')}</T>}
        <View style={{ gap: space.m }}>
          {list.map((f) => (
            <View key={f.id} style={[styles.feature, { backgroundColor: p.surface }]}>
              <T style={type.body}>{t(f.title)}</T>
              <T tone="muted" style={type.label}>{t(f.line)}</T>
            </View>
          ))}
        </View>
        {short && buying}
      </ScrollView>
      {!short && buying}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.side, paddingBottom: space.xl, gap: space.l },
  feature: { borderRadius: radius.row, paddingHorizontal: space.l, paddingVertical: space.m, gap: 2 },
  bottom: { paddingHorizontal: space.side, gap: space.s },
  links: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: space.l },
  option: { borderRadius: radius.row, borderWidth: 2, paddingHorizontal: space.l, paddingVertical: space.s, gap: 2 },
});
