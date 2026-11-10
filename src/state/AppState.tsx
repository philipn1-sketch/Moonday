import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import { predict, type Prediction } from '../core/cycle';
import { today } from '../core/days';
import { SNACKBAR_MS } from '../config';
import { DEFAULT_SETTINGS, type DayKey, type DayLog, type Settings } from '../core/types';
import * as db from '../data/db';
import { planReminders } from '../core/reminders';
import * as notify from '../services/notify';
import { glanceDays } from '../core/glance';
import { shareGlance } from '../services/glance';
import * as health from '../services/health';
import { hasPlus } from '../core/plus';
import { owned } from '../services/purchases';
import { makeCode, mergeDays, sharedOf, type Vault } from '../core/sync';
import { deleteVault, fetchVault, newCodeBytes, storeVault, vaultAvailable } from '../services/vault';

export interface SnackAction {
  label: string;
  onPress: () => void;
}
interface Snack {
  id: number;
  message: string;
  actions: SnackAction[];
}

interface App {
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  days: DayLog[];
  /** One day's log; an empty one for a day with nothing on it yet. */
  dayLog: (date: DayKey) => DayLog;
  /** Changes part of a day's log; fields set to undefined are cleared. */
  saveDay: (date: DayKey, patch: Partial<DayLog>) => void;
  todayKey: DayKey;
  prediction: Prediction;
  /** Moonday Plus is on: bought, or within the free week. */
  plus: boolean;
  /** Backup and partner sharing. */
  sync: { state: 'off' | 'syncing' | 'ok' | 'offline'; lastOk?: number };
  startSharing: () => Promise<string>;
  /** Joins with a code from her phone: as her partner (view only) or as her own new phone (restore). */
  joinFamily: (code: string, role: 'owner' | 'partner') => Promise<'joined' | 'notFound' | 'offline'>;
  stopSharing: () => void;
  deleteBackup: () => Promise<boolean>;
  /** Turns Apple Health on: asks permission, sends her period days, and brings in ones logged elsewhere. */
  connectHealth: () => Promise<boolean>;
  /** A partner's phone views her cycle but doesn't log. */
  viewOnly: boolean;
  snack: Snack | null;
  showSnack: (message: string, actions?: SnackAction[]) => void;
  hideSnack: () => void;
}

const Ctx = createContext<App | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => {
    const s = { ...DEFAULT_SETTINGS, ...db.loadSettings() };
    // the free week of Plus starts the first time Moonday opens, and is saved so a restart can't restart it
    if (!s.plus?.trialStartedAt) {
      s.plus = { ...s.plus, trialStartedAt: Date.now() };
      db.putSettings(s);
    }
    return s;
  });
  const [days, setDays] = useState<DayLog[]>(() => db.loadDays());
  const [todayKey, setTodayKey] = useState(() => today());
  const [snack, setSnack] = useState<Snack | null>(null);
  const daysRef = useRef(days);
  const healthOn = useRef(!!settings.health);
  healthOn.current = !!settings.health;
  daysRef.current = days;
  const snackId = useRef(0);

  // a new day can start while the app is open or in the background
  useEffect(() => {
    const check = () => setTodayKey(today());
    const timer = setInterval(check, 60_000);
    const sub = RNAppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      db.putSettings(next);
      return next;
    });
  }, []);

  const dayLog = useCallback((date: DayKey) => daysRef.current.find((d) => d.date === date) ?? { date }, []);

  const saveDay = useCallback((date: DayKey, patch: Partial<DayLog>) => {
    const before = daysRef.current.find((d) => d.date === date) ?? { date };
    const next: DayLog = { ...before, ...patch, date, updatedAt: Date.now() };
    for (const k of Object.keys(next) as (keyof DayLog)[]) if (next[k] === undefined) delete next[k];
    db.putDay(next);
    const rest = daysRef.current.filter((d) => d.date !== date);
    daysRef.current = [...rest, next];
    setDays(daysRef.current);
    // a change to the flow goes to Apple Health, when she has it on
    if (healthOn.current && (before.flow ?? null) !== (next.flow ?? null)) health.writeDay(daysRef.current, next).catch(() => {});
  }, []);

  const prediction = useMemo(() => predict(days, settings, todayKey), [days, settings, todayKey]);

  // reminders follow her log and settings: an early or late period moves them
  useEffect(() => {
    // a partner's phone shows her cycle but is never sent her reminders
    const partner = settings.sync?.role === 'partner';
    const plan = partner ? [] : planReminders(prediction, settings.reminders, Date.now(), settings.goal === 'pregnant');
    notify.syncReminders(plan, partner ? { ...settings.reminders, pill: null, log: null } : settings.reminders).catch(() => {});
  }, [prediction, settings.reminders, settings.goal, settings.sync?.role]);

  const plus = hasPlus(settings, Date.now());

  // the widget, Watch and Siri follow her log
  useEffect(() => {
    shareGlance(glanceDays(days, settings, todayKey), plus, settings.lock);
  }, [days, settings, todayKey, plus]);

  // period days logged in other apps come in when Moonday opens
  const pulling = useRef(false);
  const pullHealth = useCallback(async () => {
    if (!healthOn.current || settings.sync?.role === 'partner') return;
    if (pulling.current) return;
    pulling.current = true;
    try {
      const read = await health.readNewDays(daysRef.current, today());
      // she may have logged one of these days herself while Health was being read: hers stays
      const have = new Set(daysRef.current.map((d) => d.date));
      const fresh = read.filter((d) => !have.has(d.date));
      if (fresh.length === 0) return;
      for (const d of fresh) db.putDay(d);
      daysRef.current = [...daysRef.current, ...fresh];
      setDays(daysRef.current);
    } finally {
      pulling.current = false;
    }
  }, [settings.sync?.role]);
  useEffect(() => {
    pullHealth().catch(() => {});
    const sub = RNAppState.addEventListener('change', (st) => st === 'active' && pullHealth().catch(() => {}));
    return () => sub.remove();
  }, [pullHealth, settings.health]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [syncState, setSyncState] = useState<App['sync']['state']>(settings.sync ? 'syncing' : 'off');
  /** Takes a merged log, writing only the days that changed; when none did, nothing is touched or redrawn. */
  const replaceDays = useCallback((next: DayLog[]) => {
    // what a day holds, apart from when it was last touched: two phones can disagree on the time alone
    const body = (d: DayLog) => JSON.stringify({ ...d, updatedAt: undefined });
    const have = new Map(daysRef.current.map((d) => [d.date, body(d)]));
    const changed = next.filter((d) => have.get(d.date) !== body(d));
    if (changed.length === 0 && next.length === daysRef.current.length) return;
    for (const d of changed) db.putDay(d);
    daysRef.current = next;
    setDays(next);
  }, []);

  /** Notes a finished sync, unless sharing was stopped or changed while it was on its way. */
  const markSynced = useCallback((code: string) => {
    setSettings((cur) => {
      if (cur.sync?.code !== code) return cur;
      const next = { ...cur, sync: { ...cur.sync, lastOk: Date.now() } };
      db.putSettings(next);
      return next;
    });
  }, []);

  /** Fetch, merge, and (on her own phone) send back. Safe to call often; a newer backup always wins day by day. */
  const syncing = useRef(false);
  const again = useRef(false);
  const deleting = useRef(false);
  const syncNow = useCallback(async () => {
    const s = settingsRef.current;
    if (!s.sync || !vaultAvailable || deleting.current) return;
    if (syncing.current) {
      // something changed while a sync was on its way: it runs once more when that one is done
      again.current = true;
      return;
    }
    const { code, role } = s.sync;
    // she may stop sharing or delete the backup while a sync is on its way: then it must not bring either back
    const stillOn = () => settingsRef.current.sync?.code === code && !deleting.current;
    syncing.current = true;
    setSyncState('syncing');
    try {
      const remote = await fetchVault(code);
      if (!stillOn()) return;
      const merged = mergeDays(daysRef.current, remote?.days ?? []);
      replaceDays(merged);
      if (role === 'partner') {
        if (remote) updateSettings({ ...remote.shared });
      } else {
        // later than the copy just read, whatever this phone's clock says, so a phone running fast can't shut the others out
        const sharedAt = Math.max(Date.now(), (remote?.sharedAt ?? 0) + 1);
        await storeVault(code, { version: 1, days: mergeDays(daysRef.current, merged), shared: sharedOf(settingsRef.current), sharedAt });
        if (!stillOn()) return;
      }
      markSynced(code);
      setSyncState('ok');
    } catch {
      if (stillOn()) setSyncState('offline');
    } finally {
      syncing.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(() => syncRef.current(), 0);
      }
    }
  }, [replaceDays, updateSettings, markSynced]);
  const syncRef = useRef(syncNow);
  syncRef.current = syncNow;

  // on opening, on coming back, and a moment after she logs something
  useEffect(() => {
    syncNow();
    const sub = RNAppState.addEventListener('change', (st) => st === 'active' && syncNow());
    return () => sub.remove();
  }, [syncNow]);
  // only what the backup holds starts a sync: the time of the last one is not part of it, or each would start the next
  const syncCode = settings.sync?.code;
  const syncRole = settings.sync?.role;
  useEffect(() => {
    if (!syncCode || syncRole === 'partner') return;
    const timer = setTimeout(syncNow, 2_000);
    return () => clearTimeout(timer);
  }, [days, settings.name, settings.goal, settings.usualCycle, settings.usualPeriod, settings.pregnancyStart, syncNow, syncCode, syncRole]);

  const startSharing = useCallback(async () => {
    const code = makeCode(newCodeBytes());
    const s = settingsRef.current;
    const v: Vault = { version: 1, days: daysRef.current, shared: sharedOf(s), sharedAt: Date.now() };
    await storeVault(code, v);
    updateSettings({ sync: { code, role: 'owner', lastOk: Date.now() } });
    setSyncState('ok');
    return code;
  }, [updateSettings]);

  const joinFamily = useCallback(async (code: string, role: 'owner' | 'partner') => {
    try {
      const remote = await fetchVault(code);
      if (!remote) return 'notFound' as const;
      replaceDays(mergeDays(daysRef.current, remote.days));
      updateSettings({ ...remote.shared, onboarded: true, sync: { code, role, lastOk: Date.now() } });
      setSyncState('ok');
      return 'joined' as const;
    } catch {
      return 'offline' as const;
    }
  }, [replaceDays, updateSettings]);

  const connectHealth = useCallback(async () => {
    if (!(await health.connectHealth())) return false;
    updateSettings({ health: true });
    healthOn.current = true;
    await health.writeAll(daysRef.current);
    await pullHealth();
    return true;
  }, [updateSettings, pullHealth]);

  const stopSharing = useCallback(() => {
    updateSettings({ sync: undefined });
    setSyncState('off');
  }, [updateSettings]);

  const deleteBackup = useCallback(async () => {
    const s = settingsRef.current;
    if (!s.sync) return false;
    // no sync may run or finish while the backup is being deleted, or it would put it straight back.
    // Sharing only goes off once the backup is really gone: if it can't be reached she can try again.
    deleting.current = true;
    try {
      const gone = await deleteVault(s.sync.code);
      stopSharing();
      return gone;
    } finally {
      deleting.current = false;
    }
  }, [stopSharing]);

  // what this Apple ID owns, checked whenever Moonday opens: a cancelled subscription ends, a restore comes back
  useEffect(() => {
    const check = () =>
      owned()
        .then((o) => setSettings((s) => {
          if ((s.plus?.owned ?? null) === o || (s.plus?.owned === 'lifetime' && o === null)) return s;
          const next = { ...s, plus: { ...s.plus, owned: o ?? undefined } };
          db.putSettings(next);
          return next;
        }))
        .catch(() => {});
    check();
    const sub = RNAppState.addEventListener('change', (st) => st === 'active' && check());
    return () => sub.remove();
  }, []);

  // it goes away on its own time whichever screen is showing, so one from a while ago never turns up later
  const showSnack = useCallback((message: string, actions: SnackAction[] = []) => {
    snackId.current += 1;
    const id = snackId.current;
    setSnack({ id, message, actions });
    setTimeout(() => setSnack((cur) => (cur?.id === id ? null : cur)), SNACKBAR_MS);
  }, []);
  const hideSnack = useCallback(() => setSnack(null), []);

  const value = useMemo<App>(
    () => ({
      settings, updateSettings, days, dayLog, saveDay, todayKey, prediction, plus, snack, showSnack, hideSnack,
      sync: { state: syncState, lastOk: settings.sync?.lastOk }, startSharing, joinFamily, stopSharing, deleteBackup, connectHealth,
      viewOnly: settings.sync?.role === 'partner',
    }),
    [settings, updateSettings, days, dayLog, saveDay, todayKey, prediction, plus, snack, showSnack, hideSnack, syncState, startSharing, joinFamily, stopSharing, deleteBackup, connectHealth],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): App {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppStateProvider');
  return v;
}
