import { useEffect, useRef } from 'react';
import { AppState, Linking } from 'react-native';

import * as native from '../../modules/moonday-native';
import { today } from '../core/days';
import { t } from '../i18n';
import { useApp } from './AppState';
import { isLocked, whenUnlocked } from './lockState';

/**
 * Acts on Log period asked of Siri or tapped on the Watch. Both leave a note with the time it was asked;
 * the notes are collected here when Moonday opens, comes back, or is told by a link that one is waiting.
 * With the lock on, nothing is collected or written until she has unlocked Moonday.
 */
export function LinkActions() {
  const { saveDay, dayLog, showSnack, viewOnly } = useApp();
  const ref = useRef({ saveDay, dayLog, showSnack, viewOnly });
  ref.current = { saveDay, dayLog, showSnack, viewOnly };

  useEffect(() => {
    // the day it was asked for, not the day Moonday happens to be opened next
    const logPeriod = (at?: number) => {
      const r = ref.current;
      const day = today(typeof at === 'number' && at > 0 && at <= Date.now() ? at : Date.now());
      if (r.viewOnly || r.dayLog(day).flow) return;
      r.saveDay(day, { flow: 'medium' });
      r.showSnack(t('Logged today as a period day.'), [{ label: t('Undo'), onPress: () => ref.current.saveDay(day, { flow: undefined }) }]);
    };
    const act = (a: native.WatchAction) => a.action === 'period' && logPeriod(a.at);

    let waiting = false;
    const collect = () => {
      if (isLocked()) {
        // left where they are, safe if the app is closed meanwhile, and collected the moment she unlocks
        if (!waiting) {
          waiting = true;
          whenUnlocked(() => {
            waiting = false;
            collect();
          });
        }
        return;
      }
      native.takePendingActions().forEach(act);
    };

    collect();
    Linking.getInitialURL().then(collect).catch(() => {});
    const link = Linking.addEventListener('url', collect);
    const active = AppState.addEventListener('change', (s) => s === 'active' && collect());
    // a tap on the Watch while Moonday is running arrives straight away
    const watch = native.onWatchAction((a) => whenUnlocked(() => act(a)));
    return () => {
      link.remove();
      active.remove();
      watch.remove();
    };
  }, []);
  return null;
}
