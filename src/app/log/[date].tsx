import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { PillButton, PrimaryButton, Screen, T, TopBar } from '../../components/ui';
import { dateOf, today } from '../../core/days';
import {
  DIGESTION, DISCHARGE, ENERGY, FLOWS, MOODS, OVULATION_TEST, PREGNANCY_TEST, SEX, SLEEP, SYMPTOMS,
} from '../../core/options';
import type { DayLog } from '../../core/types';
import { t } from '../../i18n';
import { useApp } from '../../state/AppState';
import { usePalette } from '../../state/theme';
import { line, radius, space, type, wash } from '../../theme';

type Options = readonly { id: string; label: string }[];

/** A titled group of the log. It lives out here so typing in a field inside it never rebuilds the field. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <T tone="muted" style={[type.small, { textTransform: 'uppercase' }]} accessibilityRole="header">{title}</T>
      {children}
    </View>
  );
}

/**
 * A number she types. What she typed is kept as she typed it, so "36." is still there for the "5" that follows;
 * the number itself is read from it each time.
 */
function NumberInput({ value, onChange, testID, placeholder, color, placeholderColor }: {
  value: number | undefined; onChange: (n: number | undefined) => void; testID: string; placeholder: string; color: string; placeholderColor: string;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  return (
    <TextInput testID={testID} keyboardType="decimal-pad" value={text} placeholder={placeholder} placeholderTextColor={placeholderColor}
      onChangeText={(s) => {
        const typed = s.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
        setText(typed);
        const n = parseFloat(typed);
        onChange(Number.isFinite(n) ? n : undefined);
      }} style={[type.title, { color, flex: 1 }]} accessibilityLabel={placeholder} />
  );
}

/** Everything about one day, in tap sized chips. Nothing is required; saving keeps only what she picked. */
export default function LogDay() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const day = date ?? today();
  const { dayLog, saveDay, showSnack, settings, viewOnly, todayKey } = useApp();
  const imperial = settings.units === 'imperial';
  const p = usePalette();
  const [draft, setDraft] = useState<DayLog>(() => dayLog(day));
  const set = (patch: Partial<DayLog>) => setDraft((d) => ({ ...d, ...patch }));

  const one = <K extends keyof DayLog>(key: K) => (id: string) => set({ [key]: draft[key] === id ? undefined : id } as Partial<DayLog>);
  const many = (key: 'symptoms' | 'moods' | 'digestion') => (id: string) => {
    const now = draft[key] ?? [];
    set({ [key]: now.includes(id) ? now.filter((x) => x !== id) : [...now, id] });
  };

  const save = () => {
    const { date: _d, ...rest } = draft;
    saveDay(day, { ...rest, note: draft.note?.trim() || undefined });
    showSnack(t('Saved.'));
    router.back();
  };

  const chips = (opts: Options, isOn: (id: string) => boolean, toggle: (id: string) => void, color: string = p.accent, id = '') => (
    <View style={styles.chips}>
      {opts.map((o) => {
        const on = isOn(o.id);
        return (
          <Pressable key={o.id} testID={`${id}${o.id}`} onPress={() => toggle(o.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            style={({ pressed }) => [styles.chip, { backgroundColor: on ? color : p.surface, borderColor: on ? color : line(p), opacity: pressed ? 0.8 : 1 }]}>
            <T style={[type.label, { color: on ? p.onAccent : p.ink, fontWeight: on ? '700' : '500' }]}>{t(o.label)}</T>
          </Pressable>
        );
      })}
    </View>
  );
  const number = (value: number | undefined, onChange: (n: number | undefined) => void, unit: string, testID: string, placeholder: string) => (
    <View style={[styles.numberBox, { backgroundColor: p.surface }]}>
      <NumberInput value={value} onChange={onChange} testID={testID} placeholder={placeholder} color={p.ink} placeholderColor={p.muted} />
      <T tone="muted">{unit}</T>
    </View>
  );

  // a partner's phone views her cycle; it never opens or writes a day, however this screen was reached
  if (viewOnly) return <Redirect href="/" />;
  return (
    <Screen>
      <TopBar left={<PillButton label={t('Cancel')} onPress={() => router.back()} testID="cancel" />}
        title={dateOf(day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {/* a period is logged once the day has come, never ahead */}
          {(day <= todayKey || !!dayLog(day).flow) && <Section title={t('Period')}>{chips(FLOWS, (id) => draft.flow === id, one('flow'), p.period, 'flow-')}</Section>}
          <Section title={t('Symptoms')}>{chips(SYMPTOMS, (id) => !!draft.symptoms?.includes(id), many('symptoms'), p.accent, 'symptom-')}</Section>
          <Section title={t('Mood')}>{chips(MOODS, (id) => !!draft.moods?.includes(id), many('moods'))}</Section>
          <Section title={t('Energy')}>{chips(ENERGY, (id) => draft.energy === id, one('energy'))}</Section>
          <Section title={t('Sleep')}>{chips(SLEEP, (id) => draft.sleep === id, one('sleep'))}</Section>
          <Section title={t('Discharge')}>{chips(DISCHARGE, (id) => draft.discharge === id, one('discharge'), p.fertile)}</Section>
          <Section title={t('Sex')}>{chips(SEX, (id) => draft.sex === id, one('sex'))}</Section>
          <Section title={t('Digestion')}>{chips(DIGESTION, (id) => !!draft.digestion?.includes(id), many('digestion'))}</Section>
          <Section title={t('Ovulation test')}>{chips(OVULATION_TEST, (id) => draft.ovulationTest === id, one('ovulationTest'), p.ovulation)}</Section>
          <Section title={t('Pregnancy test')}>{chips(PREGNANCY_TEST, (id) => draft.pregnancyTest === id, one('pregnancyTest'))}</Section>
          <Section title={t('Pill')}>{chips([{ id: 'yes', label: t('Taken today') }], () => !!draft.pillTaken, () => set({ pillTaken: draft.pillTaken ? undefined : true }))}</Section>
          <Section title={t('Body')}>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              {number(
                draft.temperature === undefined ? undefined : imperial ? Math.round((draft.temperature * 9 / 5 + 32) * 100) / 100 : draft.temperature,
                (n) => set({ temperature: n === undefined ? undefined : imperial ? Math.round(((n - 32) * 5 / 9) * 100) / 100 : n }),
                imperial ? '°F' : '°C', 'temperature', t('Temperature'))}
              {number(
                draft.weight === undefined ? undefined : Math.round((imperial ? draft.weight / 453.592 : draft.weight / 1000) * 10) / 10,
                (n) => set({ weight: n === undefined ? undefined : Math.round(imperial ? n * 453.592 : n * 1000) }),
                imperial ? 'lb' : 'kg', 'weight', t('Weight'))}
            </View>
            {number(draft.water, (n) => set({ water: n === undefined ? undefined : Math.round(n) }), t('glasses'), 'water', t('Water'))}
          </Section>
          <Section title={t('Note')}>
            <TextInput testID="note" multiline value={draft.note ?? ''} onChangeText={(s) => set({ note: s.slice(0, 500) })}
              placeholder={t('Anything to remember')} placeholderTextColor={p.muted}
              style={[type.body, styles.note, { color: p.ink, backgroundColor: p.surface }]} accessibilityLabel={t('Note')} />
          </Section>
        </ScrollView>
        <View style={{ paddingHorizontal: space.side, paddingTop: space.s, backgroundColor: wash(p.bg, 'F2') }}>
          <PrimaryButton label={t('Save')} onPress={save} testID="save-day" />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.side, paddingBottom: space.xl, gap: space.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  chip: { minHeight: 44, borderRadius: radius.chip, borderWidth: 1.5, paddingHorizontal: space.l, justifyContent: 'center' },
  numberBox: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 56, borderRadius: radius.row, paddingHorizontal: space.l, gap: space.s },
  note: { minHeight: 96, borderRadius: radius.row, padding: space.l, textAlignVertical: 'top' },
});
