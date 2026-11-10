import { useEffect, useRef } from 'react';
import { Linking } from 'react-native';

import * as native from '../../modules/moonday-native';
import { today } from '../core/days';
import { t } from '../i18n';
import { useApp } from './AppState';
import { whenUnlocked } from './lockState';

/** Acts on moonday://action?do=period from Siri, and on Log period tapped on the Watch. */
export function LinkActions() {
  const { saveDay, todayKey, dayLog, showSnack, viewOnly } = useApp();
  const ref = useRef({ saveDay, todayKey, dayLog, showSnack, viewOnly });
  ref.current = { saveDay, todayKey, dayLog, showSnack, viewOnly };

  useEffect(() => {
    // with the lock on, nothing is written until she has unlocked Moonday; and she can always take it back
    const logPeriod = () => whenUnlocked(() => {
      const r = ref.current;
      // the day it is now, not the day Moonday was last looked at: the Watch can wake a long suspended app
      const day = today();
      if (r.viewOnly || r.dayLog(day).flow) return;
      r.saveDay(day, { flow: 'medium' });
      r.showSnack(t('Logged today as a period day.'), [{ label: t('Undo'), onPress: () => ref.current.saveDay(day, { flow: undefined }) }]);
    });
    const act = (url: string | null | undefined) => {
      if (url && /action\?(?:.*&)?do=period\b/.test(url)) logPeriod();
    };
    Linking.getInitialURL().then(act).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => act(e.url));
    native.takePendingActions().forEach((a) => a.action === 'period' && logPeriod());
    const watch = native.onWatchAction((a) => a.action === 'period' && logPeriod());
    return () => {
      sub.remove();
      watch.remove();
    };
  }, []);
  return null;
}
