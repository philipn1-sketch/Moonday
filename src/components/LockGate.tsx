import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { t } from '../i18n';
import { unlock } from '../services/lock';
import { useApp } from '../state/AppState';
import { setLocked as publishLocked } from '../state/lockState';
import { usePalette } from '../state/theme';
import { space, type } from '../theme';
import { PrimaryButton, T } from './ui';

/**
 * With the lock on, Moonday is covered whenever it opens or comes back from the background, until Face ID
 * or the phone's passcode says it is her.
 *
 * Two things cover it. Leaving for the background locks it: coming back asks for Face ID, once. Merely
 * losing focus (the app switcher, Control Center, the App Store's payment sheet, Face ID's own sheet) only
 * veils it, so the app switcher never shows her log, and the veil lifts by itself when she is back.
 *
 * The cover is drawn over the whole window, above a day's log or the Plus sheet too.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const { settings } = useApp();
  const p = usePalette();
  const [locked, setLockedState] = useState(() => {
    publishLocked(settings.lock);
    return settings.lock;
  });
  const [veiled, setVeiled] = useState(false);
  const lockedRef = useRef(locked);
  const asking = useRef(false);
  // Face ID is offered once each time she comes back; after a cancel it waits for the Unlock button
  const offered = useRef(false);

  const setLocked = (next: boolean) => {
    lockedRef.current = next;
    setLockedState(next);
  };

  const ask = async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (await unlock()) setLocked(false);
    } finally {
      asking.current = false;
    }
  };

  const isLocked = locked && settings.lock;
  useEffect(() => {
    publishLocked(isLocked);
  }, [isLocked]);

  useEffect(() => {
    if (!settings.lock) {
      setLocked(false);
      setVeiled(false);
      return;
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') {
        offered.current = false;
        setLocked(true);
        setVeiled(true);
      } else if (s === 'inactive') {
        setVeiled(true);
      } else if (s === 'active') {
        setVeiled(false);
        if (lockedRef.current && !offered.current) {
          offered.current = true;
          ask().catch(() => {});
        }
      }
    });
    return () => sub.remove();
  }, [settings.lock]);

  useEffect(() => {
    if (lockedRef.current && settings.lock && AppState.currentState === 'active') {
      offered.current = true;
      ask().catch(() => {});
    }
    // only when Moonday first opens: later prompts come from returning to the app
  }, []);

  const cover = (isLocked || (veiled && settings.lock)) && (
    <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: p.bg }]} accessibilityViewIsModal>
      <View style={[styles.moon, { backgroundColor: p.period }]}><View style={[styles.bite, { backgroundColor: p.bg }]} /></View>
      {isLocked && <T style={type.title}>{t('Moonday is locked')}</T>}
      {isLocked && <View style={{ alignSelf: 'stretch' }}><PrimaryButton label={t('Unlock')} onPress={() => ask().catch(() => {})} testID="unlock" /></View>}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      {children}
      {/* on the iPhone the cover belongs to the window itself, so nothing iOS presents can sit above it */}
      {cover && (Platform.OS === 'ios' ? <FullWindowOverlay>{cover}</FullWindowOverlay> : cover)}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { alignItems: 'center', justifyContent: 'center', gap: space.xl, padding: space.xxl },
  moon: { width: 72, height: 72, borderRadius: 36, overflow: 'hidden' },
  bite: { position: 'absolute', width: 72, height: 72, borderRadius: 36, left: 22, top: -12 },
});
