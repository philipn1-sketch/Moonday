import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { CycleDial } from '../components/CycleDial';
import { Rise, Settle, Tap } from '../components/motion';
import { MonthView } from '../components/MonthView';
import { PlusCard } from '../components/PlusGate';
import { PregnancyView } from '../components/PregnancyView';
import { TabBar } from '../components/TabBar';
import { Card, PrimaryButton, QuietButton, Screen, SecondaryButton, SnackbarSlot, T } from '../components/ui';
import { chanceOn, flagsFor } from '../core/cycle';
import { addDays, dateOf, diff } from '../core/days';
import { PHASE_NAME, PHASE_TIP } from '../core/options';
import { isEmptyDay } from '../core/sync';
import { t, tn } from '../i18n';
import { locked } from '../services/haptics';
import { useApp } from '../state/AppState';
import { FLAG_TEXT } from '../core/report';
import { usePalette } from '../state/theme';
import { line, phaseColor, radius, space, type, wash } from '../theme';

const weekday = (d: string) => dateOf(d).toLocaleDateString(undefined, { weekday: 'narrow' });

/** Where she is in her cycle today, what comes next, and one tap to log. */
export default function Today() {
  const { prediction: pr, todayKey, dayLog, saveDay, showSnack, settings, days, plus, viewOnly } = useApp();
  const p = usePalette();
  const [area, setArea] = useState(0);
  // A wide, tall window (the unfolded iPhone Duo) is a double page: the dial and today on the left,
  // the calendar on the right. A phone on its side is too short for that.
  const { width, height } = useWindowDimensions();
  const double = width >= 700 && height >= 500;
  const flags = flagsFor(pr);
  const accent = phaseColor(p, pr.phase);
  const log = dayLog(todayKey);
  // anything noted today besides the period itself
  const noted = !isEmptyDay({ ...log, flow: undefined });
  const chance = plus && settings.goal === 'conceive' && pr.phase ? chanceOn(pr, todayKey) : null;

  const headline = pr.phase === null
    ? t('Log your period to start')
    : pr.inPeriod
      ? t('Period day {n}', { n: diff(pr.lastPeriod!.start, todayKey) + 1 })
      : pr.daysLate > 60
        // months late most often means a period wasn't logged, not that one is missing
        ? t('Log your latest period')
        : pr.daysLate > 0
        ? tn('{n} day late', '{n} days late', pr.daysLate)
        : pr.daysUntilPeriod === 0
          ? t('Period expected today')
          : tn('Period in {n} day', 'Period in {n} days', pr.daysUntilPeriod ?? 0);

  const lastTap = useRef(0);
  const togglePeriod = () => {
    // a quick second tap would take the day straight back off: one tap at a time
    if (Date.now() - lastTap.current < 800) return;
    lastTap.current = Date.now();
    if (log.flow) {
      const was = log.flow;
      saveDay(todayKey, { flow: undefined });
      showSnack(t('Removed today from your period.'), [{ label: t('Undo'), onPress: () => saveDay(todayKey, { flow: was }) }]);
    } else {
      saveDay(todayKey, { flow: 'medium' });
      locked();
      showSnack(pr.inPeriod ? t('Logged today as a period day.') : t('Period started. Predictions updated.'), [
        { label: t('Undo'), onPress: () => saveDay(todayKey, { flow: undefined }) },
      ]);
    }
  };

  // a phone on its side keeps the dial small enough for the button to show under it
  const dial = height < 500 ? Math.max(160, Math.min(200, area - 40)) : Math.min(320, Math.max(220, area - 40));
  if (!settings.onboarded && days.length === 0) return <Redirect href="/welcome" />;
  // her pregnancy week is hers with or without Plus: the cycle view would call her period weeks late
  if (settings.goal === 'pregnant' && settings.pregnancyStart) {
    return (
      <Screen>
        <PregnancyView start={settings.pregnancyStart} day={todayKey} name={settings.name} />
        <TabBar current="today" />
      </Screen>
    );
  }
  // pregnant, but the date her last period started isn't set yet: ask for it rather than offer to log a period
  if (settings.goal === 'pregnant') {
    return (
      <Screen>
        <View style={[styles.body, { flex: 1, paddingTop: space.xl }]}>
          {settings.name ? <T style={type.title}>{t('Hi {name}', { name: settings.name })}</T> : null}
          <Card style={{ gap: space.m }}>
            <T style={type.body}>{t('When did your last period start before the pregnancy?')}</T>
            <SecondaryButton label={t('Settings')} onPress={() => router.push('/settings')} testID="set-pregnancy-date" strong />
          </Card>
        </View>
        <TabBar current="today" />
      </Screen>
    );
  }
  return (
    <Screen maxWidth={double ? 2 * PAGE_WIDTH : undefined}>
      <View style={styles.pages}>
      <View style={double ? styles.leftPage : styles.page}>
      <Rise style={styles.top}>
        <T tone="muted" style={type.label}>{dateOf(todayKey).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</T>
        {settings.name ? <T style={type.title}>{viewOnly ? t("{name}'s cycle", { name: settings.name }) : t('Hi {name}', { name: settings.name })}</T> : null}
      </Rise>
      <ScrollView contentContainerStyle={styles.body} onLayout={(e) => setArea(e.nativeEvent.layout.width)}>
        <Rise order={1}>
        <View style={styles.week} accessibilityLabel={t('This week')}>
          {Array.from({ length: 7 }, (_, i) => addDays(todayKey, i - 3)).map((d) => {
            const on = d === todayKey;
            const logged = dayLog(d);
            return (
              <Pressable key={d} disabled={viewOnly} onPress={() => router.push(`/log/${d}`)} style={[styles.weekDay, on && { backgroundColor: p.surface }]} accessibilityRole="button"
                accessibilityLabel={dateOf(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}>
                <T tone="muted" style={type.small}>{weekday(d)}</T>
                <T style={[type.body, on && { fontWeight: '800' }]}>{dateOf(d).getDate()}</T>
                <View style={[styles.weekDot, { backgroundColor: logged.flow ? p.period : !isEmptyDay(logged) ? p.muted : 'transparent' }]} />
              </Pressable>
            );
          })}
        </View>
        </Rise>

        <Rise order={2} style={{ alignItems: 'center' }}>
          {/* the one big moment on Today: the dial settles when today is logged as a period day, or taken off */}
          <Settle moment={log.flow ? 'period' : 'none'}>
          <CycleDial prediction={pr} day={todayKey} size={dial}>
            <View style={styles.centre} accessible accessibilityLabel={`${headline}. ${pr.phase ? t(PHASE_NAME[pr.phase]) : ''}`}>
              {pr.cycleDay !== null && <T tone="muted" style={type.label}>{t('Cycle day {n}', { n: pr.cycleDay })}</T>}
              <T style={[type.hero, styles.headline, { fontSize: dial > 280 ? 34 : 28 }]} numberOfLines={2} adjustsFontSizeToFit>{headline}</T>
              {pr.inPeriod && pr.nextPeriod && (
                <T tone="muted" style={[type.label, { textAlign: 'center' }]}>
                  {t('Next period around {date}', { date: dateOf(pr.nextPeriod.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) })}
                </T>
              )}
              {pr.phase && (
                <View style={[styles.phase, { backgroundColor: wash(accent, '33') }]}>
                  <T style={[type.small, { color: accent }]}>{t(PHASE_NAME[pr.phase])}</T>
                </View>
              )}
            </View>
          </CycleDial>
          </Settle>
        </Rise>

        {/* once today is logged the way back is quiet, so a second impatient tap doesn't undo it */}
        {!viewOnly && <Rise order={3}>{log.flow
          ? <QuietButton label={t('Remove today from period')} onPress={togglePeriod} testID="period-today" />
          : <PrimaryButton label={pr.inPeriod ? t('Log period today') : t('Log period')} onPress={togglePeriod} testID="period-today" />}</Rise>}

        {/* right under the button, so a tip card can't push it below the fold */}
        {!viewOnly && <Rise order={4}><Tap onPress={() => router.push(`/log/${todayKey}`)} testID="log-today" accessibilityRole="button"
          style={[styles.logCard, { backgroundColor: p.surface }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={type.title}>{t('How are you today?')}</T>
            <T tone="muted" style={type.label}>{noted ? t('Logged for today. Tap to see or change.') : t('Symptoms, mood, discharge, sex, tests and more')}</T>
          </View>
          <View style={[styles.plus, { backgroundColor: p.accent }]}><T tone="onAccent" style={type.title}>+</T></View>
        </Tap></Rise>}

        {/* the rest of the page follows in one step, keeping the same space between its cards */}
        <Rise order={5} style={{ gap: space.l }}>
        {!plus && settings.goal !== 'track' && <PlusCard feature="modes" />}

        {chance && (
          <Card style={{ gap: space.xs, borderWidth: 1.5, borderColor: wash(p.fertile, '80') }} >
            <T tone="muted" style={type.small}>{t('CHANCE OF CONCEIVING TODAY')}</T>
            <T style={[type.title, { color: chance === 'low' ? p.muted : p.fertile }]} testID="chance">
              {chance === 'high' ? t('High') : chance === 'medium' ? t('Medium') : t('Low')}
            </T>
          </Card>
        )}

        {pr.phase && (
          <Card style={{ gap: space.s }}>
            <T style={type.title}>{t(PHASE_NAME[pr.phase])}</T>
            <T tone="muted" style={type.label}>{t(PHASE_TIP[pr.phase])}</T>
            {pr.fertile && !pr.inPeriod && pr.daysLate === 0 && (
              <T tone="muted" style={type.small}>
                {t('Fertile window {from} to {to}', {
                  from: dateOf(pr.fertile.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
                  to: dateOf(pr.fertile.end).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
                })}
              </T>
            )}
          </Card>
        )}


        {flags.length > 0 && (
          <Card style={{ gap: space.xs, borderWidth: 1.5, borderColor: wash(p.period, '80') }}>
            <T style={type.body}>{t('Worth mentioning to a doctor')}</T>
            {flags.map((f) => <T key={f} tone="muted" style={type.label}>{`• ${t(FLAG_TEXT[f])}`}</T>)}
          </Card>
        )}
        <T tone="muted" style={[type.small, { textAlign: 'center' }]}>
          {pr.stats.confidence === 'high' ? t('Predictions are based on your last cycles.') : t('Predictions get better with each cycle you log.')}
        </T>
        </Rise>
      </ScrollView>
      </View>
      {double && (
        <View style={[styles.rightPage, { borderLeftColor: line(p) }]}>
          <MonthView />
        </View>
      )}
      </View>
      {/* floats above the tab bar: when it goes nothing moves, so a late tap where Undo was can't land on the card */}
      <View style={styles.snackHolder}>
        <View style={styles.snackFloat}><SnackbarSlot /></View>
      </View>
      <TabBar current="today" />
    </Screen>
  );
}

/** The widest each page of the double page gets. */
const PAGE_WIDTH = 560;

const styles = StyleSheet.create({
  snackHolder: { height: 0, zIndex: 2 },
  snackFloat: { position: 'absolute', left: space.side, right: space.side, bottom: space.s },
  pages: { flex: 1, flexDirection: 'row' },
  page: { flex: 1 },
  leftPage: { flex: 1, maxWidth: PAGE_WIDTH },
  rightPage: { flex: 1, maxWidth: PAGE_WIDTH, borderLeftWidth: StyleSheet.hairlineWidth },
  top: { paddingHorizontal: space.side, paddingTop: space.s, paddingBottom: space.s, gap: 2 },
  body: { paddingHorizontal: space.side, paddingBottom: space.xl, gap: space.l },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', paddingVertical: space.s, width: 44, borderRadius: radius.chip, gap: 2 },
  weekDot: { width: 6, height: 6, borderRadius: 3 },
  centre: { alignItems: 'center', paddingHorizontal: space.xxl + space.l, gap: space.xs },
  headline: { textAlign: 'center' },
  phase: { borderRadius: 999, paddingHorizontal: space.m, paddingVertical: 4, marginTop: space.xs },
  logCard: { flexDirection: 'row', alignItems: 'center', gap: space.m, borderRadius: radius.card, padding: space.l, paddingLeft: space.xl },
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
