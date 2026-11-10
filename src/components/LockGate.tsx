import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Modal, StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { unlock } from '../services/lock';
import { useApp } from '../state/AppState';
import { setLocked as publishLocked } from '../state/lockState';
import { usePalette } from '../state/theme';
import { space, type } from '../theme';
import { PrimaryButton, T } from './ui';

/**
 * With the lock on, Moonday is covered whenever it opens or comes back from the background, until Face ID
 * or the phone's passcode says it is her. The cover also hides her data in the app switcher. It is a Modal so
 * that it sits above a day's log or the Plus sheet too, which iOS presents over the rest of the app.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const { settings } = useApp();
  const p = usePalette();
  const [locked, setLocked] = useState(() => {
    publishLocked(settings.lock);
    return settings.lock;
  });
  const asking = useRef(false);
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const covered = locked && settings.lock;

  useEffect(() => {
    publishLocked(covered);
  }, [covered]);

  const ask = async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (await unlock()) setLocked(false);
    } finally {
      asking.current = false;
    }
  };

  useEffect(() => {
    if (!settings.lock) {
      setLocked(false);
      return;
    }
    const sub = AppState.addEventListener('change', (s) => {
      // covered as soon as she leaves, so the app switcher never shows her log
      if (s === 'background' || s === 'inactive') setLocked(true);
      // asking waits until she is looking at Moonday: a prompt fired while leaving would fail unseen
      if (s === 'active' && lockedRef.current) ask().catch(() => {});
    });
    return () => sub.remove();
  }, [settings.lock]);

  useEffect(() => {
    if (locked && settings.lock && AppState.currentState === 'active') ask().catch(() => {});
    // only when Moonday first opens: later prompts come from returning to the app
  }, []);

  return (
    <View style={{ flex: 1 }}>
      {children}
      <Modal visible={covered} animationType="none" presentationStyle="fullScreen" onRequestClose={() => {}}>
        <View style={[styles.cover, { backgroundColor: p.bg }]} accessibilityViewIsModal>
          <View style={[styles.moon, { backgroundColor: p.period }]}><View style={[styles.bite, { backgroundColor: p.bg }]} /></View>
          <T style={type.title}>{t('Moonday is locked')}</T>
          <View style={{ alignSelf: 'stretch' }}><PrimaryButton label={t('Unlock')} onPress={() => ask().catch(() => {})} testID="unlock" /></View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, padding: space.xxl },
  moon: { width: 72, height: 72, borderRadius: 36, overflow: 'hidden' },
  bite: { position: 'absolute', width: 72, height: 72, borderRadius: 36, left: 22, top: -12 },
});
