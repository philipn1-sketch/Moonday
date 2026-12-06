import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import { predict, type Prediction } from '../core/cycle';
import { today } from '../core/days';
import { SNACKBAR_MS, SNACKBAR_UNDO_MS } from '../config';
import { DEFAULT_SETTINGS, type DayKey, type DayLog, type Settings } from '../core/types';
import * as db from '../data/db';
import { planReminders } from '../core/reminders';
import * as notify from '../services/notify';
import { glanceDays } from '../core/glance';
import { clearGlance, shareGlance } from '../services/glance';
import * as health from '../services/health';
import { hasPlus } from '../core/plus';
import { owned } from '../services/purchases';
import { cleanCode, isEmptyDay, makeCode, mergeDays, partnerDays, sharedOf } from '../core/sync';
import { loggedCount, reviewMilestone } from '../core/review';
import { askForReview } from '../services/review';
import { deleteVault, fetchVault, forgetKeys, newCodeBytes, storeVault, vaultAvailable } from '../services/vault';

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
  /** Moonday Plus is on: a plan she pays for (free trial included), or Plus for life bought before. */
  plus: boolean;
  /** Backup and partner sharing. */
  sync: { state: 'off' | 'syncing' | 'ok' | 'offline'; lastOk?: number };
  startSharing: () => Promise<string>;
  /** Joins with a code from her phone: as her partner (view only) or as her own new phone (restore). */
  joinFamily: (code: string, role: 'owner' | 'partner') => Promise<'joined' | 'notFound' | 'offline' | 'hasLog'>;
  /** A new code for her partner's copy; the old one stops working. */
  changePartnerCode: () => Promise<string>;
  stopSharing: () => void;
  deleteBackup: () => Promise<boolean>;
  /**
   * Delete all my data: her log, settings, reminders, the widget and Watch summary, Moonday's days in Apple
   * Health, the keys for her codes, and her online backup and partner copy. Plus stays. 'offline' when the
   * backup couldn't be reached: then nothing is deleted, so she can try again.
   */
  deleteAll: () => Promise<'done' | 'offline'>;
  /** Turns Apple Health on: asks permission, sends her period days, and brings in ones logged elsewhere. */
  connectHealth: () => Promise<boolean>;
  /** A partner's phone views her cycle but doesn't log. */
  viewOnly: boolean;
  snack: Snack | null;
  showSnack: (message: string, actions?: SnackAction[]) => void;
  hideSnack: () => void;
}

const Ctx = createContext<App | null>(null);

/** When this run of Moonday started: an install date from this run means it is her first session. */
const LAUNCHED_AT = Date.now();

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => {
    const s = { ...DEFAULT_SETTINGS, ...db.loadSettings() };
    if (s.installedAt === undefined) {
      s.installedAt = Date.now();
      db.putSettings(s);
    }
    return s;
  });
  const [days, setDays] = useState<DayLog[]>(() => db.loadDays());
  const [todayKey, setTodayKey] = useState(() => today());
  const [snack, setSnack] = useState<Snack | null>(null);
  const daysRef = useRef(days);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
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

  // Right after a new day is logged: at a milestone, ask the store for a rating once the screen has
  // settled, and only while Moonday is still open. A partner's phone only views, so it never asks.
  const maybeAskForReview = useCallback(() => {
    const s = settingsRef.current;
    if (s.sync?.role === 'partner') return;
    const now = Date.now();
    const firstSession = (s.installedAt ?? now) >= LAUNCHED_AT;
    const milestone = reviewMilestone(s, loggedCount(daysRef.current), now, s.onboarded === true, firstSession);
    if (milestone === null) return;
    setTimeout(() => {
      if (RNAppState.currentState !== 'active') return;
      setSettings((cur) => {
        const next = { ...cur, reviewMilestone: milestone, reviewLastAsk: now };
        db.putSettings(next);
        return next;
      });
      askForReview().catch(() => {});
    }, 1500);
  }, []);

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
    if (isEmptyDay(before) && !isEmptyDay(next)) maybeAskForReview();
  }, [maybeAskForReview]);

  const prediction = useMemo(() => predict(days, settings, todayKey), [days, settings, todayKey]);

  // reminders follow her log and settings: an early or late period moves them
  useEffect(() => {
    // a partner's phone shows her cycle but is never sent her reminders
    const partner = settings.sync?.role === 'partner';
    const plan = partner ? [] : planReminders(prediction, settings.reminders, Date.now(), settings.goal === 'pregnant');
    notify.syncReminders(plan, partner ? { ...settings.reminders, pill: null, log: null } : settings.reminders).catch(() => {});
  }, [prediction, settings.reminders, settings.goal, settings.sync?.role]);

  const plus = hasPlus(settings);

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

  /** Ends sharing on this phone. A partner's phone forgets her cycle with it: it was only ever lent. */
  const endSharing = useCallback(() => {
    const sy = settingsRef.current.sync;
    if (!sy) return;
    forgetKeys(sy.code, sy.role === 'partner' ? 'partner' : 'backup');
    if (sy.partnerCode) forgetKeys(sy.partnerCode, 'partner');
    if (sy.role === 'partner') {
      db.clearDays();
      daysRef.current = [];
      setDays([]);
      updateSettings({ sync: undefined, name: '', goal: 'track', pregnancyStart: undefined, onboarded: false });
    } else {
      updateSettings({ sync: undefined });
    }
    setSyncState('off');
  }, [updateSettings]);

  /**
   * On her phones: fetch her backup, merge, and send back both it and her partner's copy. On a partner's phone:
   * fetch their copy and show exactly that. Safe to call often.
   */
  const syncing = useRef(false);
  const again = useRef(false);
  const deleting = useRef(false);
  /** Waits for a sync that is already on its way to finish. */
  const quiet = async () => {
    for (let i = 0; i < 200 && syncing.current; i++) await new Promise((r) => setTimeout(r, 100));
  };
  const syncNow = useCallback(async () => {
    const s = settingsRef.current;
    if (!s.sync || !vaultAvailable || deleting.current) return;
    if (syncing.current) {
      // something changed while a sync was on its way: it runs once more when that one is done
      again.current = true;
      return;
    }
    const { code, role, partnerCode } = s.sync;
    // she may stop sharing or delete the backup while a sync is on its way: then it must not bring either back
    const stillOn = () => settingsRef.current.sync?.code === code && !deleting.current;
    syncing.current = true;
    setSyncState('syncing');
    try {
      const remote = await fetchVault(code, role === 'partner' ? 'partner' : 'backup');
      if (!stillOn()) return;
      if (!remote && (role === 'partner' || s.sync.lastOk)) {
        // it was there and now it isn't: she deleted it, or changed the partner code. Sharing is over here too,
        // and this phone must not put back what she removed.
        endSharing();
        return;
      }
      if (role === 'partner') {
        // her partner's phone holds what her copy holds, no more and no less
        if (remote) {
          const keep = new Set(remote.days.map((d) => d.date));
          if (daysRef.current.some((d) => !keep.has(d.date))) {
            db.clearDays();
            daysRef.current = [];
            setDays([]);
          }
          replaceDays(remote.days);
          updateSettings({ ...remote.shared });
        }
      } else {
        const merged = mergeDays(daysRef.current, remote?.days ?? []);
        replaceDays(merged);
        // another phone of hers may have changed the partner code: the backup says which one is current
        const current = remote?.partnerCode ?? partnerCode;
        if (current !== partnerCode) {
          setSettings((cur) => {
            if (cur.sync?.code !== code) return cur;
            const next = { ...cur, sync: { ...cur.sync, partnerCode: current } };
            db.putSettings(next);
            return next;
          });
          if (partnerCode) forgetKeys(partnerCode, 'partner');
        }
        const now = settingsRef.current;
        const all = mergeDays(daysRef.current, merged);
        await storeVault(code, { version: 2, days: all, shared: sharedOf(now), partnerCode: current, sharedAt: 0 });
        if (!stillOn()) return;
        if (current) await storeVault(code, { version: 2, days: partnerDays(all), shared: sharedOf(now), sharedAt: 0 }, current);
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
  }, [replaceDays, updateSettings, markSynced, endSharing]);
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

  /** Makes her two codes and sends the first copies. Gives back the one to send to her partner. */
  const startSharing = useCallback(async () => {
    const code = makeCode(newCodeBytes());
    const partnerCode = makeCode(newCodeBytes());
    const s = settingsRef.current;
    await storeVault(code, { version: 2, days: daysRef.current, shared: sharedOf(s), partnerCode, sharedAt: 0 });
    await storeVault(code, { version: 2, days: partnerDays(daysRef.current), shared: sharedOf(s), sharedAt: 0 }, partnerCode);
    updateSettings({ sync: { code, partnerCode, role: 'owner', lastOk: Date.now() } });
    setSyncState('ok');
    return partnerCode;
  }, [updateSettings]);

  /**
   * Gives her partner's copy a new code and removes the old one, so whoever had the old code sees nothing more.
   * Gives back the new code to send.
   */
  const changePartnerCode = useCallback(async () => {
    const sy = settingsRef.current.sync;
    if (!sy || sy.role !== 'owner') throw new Error('not sharing');
    // no sync may run meanwhile: one still holding the old code would put the old copy back after it is removed
    deleting.current = true;
    try {
      await quiet();
      const next = makeCode(newCodeBytes());
      const now = settingsRef.current;
      await storeVault(sy.code, { version: 2, days: partnerDays(daysRef.current), shared: sharedOf(now), sharedAt: 0 }, next);
      // her backup names the new code before the old copy goes, so another phone of hers follows it too
      await storeVault(sy.code, { version: 2, days: daysRef.current, shared: sharedOf(now), partnerCode: next, sharedAt: 0 });
      updateSettings({ sync: { ...sy, partnerCode: next, lastOk: Date.now() } });
      if (sy.partnerCode) {
        await deleteVault(sy.code, sy.partnerCode);
        forgetKeys(sy.partnerCode, 'partner');
      }
      return next;
    } finally {
      deleting.current = false;
    }
  }, [updateSettings]);

  /**
   * Joins with a code: her partner's phone with the partner code (view only), or her own new phone with her
   * backup code (everything comes back). A phone with a log of its own can't become a partner's view of hers.
   */
  const joinFamily = useCallback(async (code: string, role: 'owner' | 'partner') => {
    if (role === 'partner' && daysRef.current.some((d) => !isEmptyDay(d))) return 'hasLog' as const;
    try {
      const remote = await fetchVault(code, role === 'partner' ? 'partner' : 'backup');
      if (!remote) return 'notFound' as const;
      replaceDays(role === 'partner' ? remote.days : mergeDays(daysRef.current, remote.days));
      updateSettings({ ...remote.shared, onboarded: true, sync: { code: cleanCode(code), role, lastOk: Date.now(), ...(role === 'owner' && remote.partnerCode ? { partnerCode: remote.partnerCode } : {}) } });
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

  const stopSharing = endSharing;

  /** Deletes her backup and her partner's copy, for every phone. Sharing only goes off once both are really gone. */
  const deleteBackup = useCallback(async () => {
    const sy = settingsRef.current.sync;
    if (!sy || sy.role !== 'owner') return false;
    // no sync may run or finish meanwhile, or it would put them straight back
    deleting.current = true;
    try {
      await quiet();
      const partnerGone = sy.partnerCode ? await deleteVault(sy.code, sy.partnerCode) : true;
      const gone = (await deleteVault(sy.code)) && partnerGone;
      if (gone) endSharing();
      return gone;
    } finally {
      deleting.current = false;
    }
  }, [endSharing]);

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
    setTimeout(() => setSnack((cur) => (cur?.id === id ? null : cur)), actions.length > 0 ? SNACKBAR_UNDO_MS : SNACKBAR_MS);
  }, []);
  const hideSnack = useCallback(() => setSnack(null), []);

  const deleteAll = useCallback(async () => {
    const sy = settingsRef.current.sync;
    // the online copies go first: if they can't be reached, nothing is deleted yet and she can try again
    if (sy?.role === 'owner' && vaultAvailable) {
      if (!(await deleteBackup())) return 'offline' as const;
    } else if (sy) {
      endSharing();
    }
    if (settingsRef.current.health) await health.removeAll(daysRef.current).catch(() => {});
    await notify.clearReminders().catch(() => {});
    clearGlance();
    db.clearAll();
    daysRef.current = [];
    setDays([]);
    setSyncState('off');
    // Plus belongs to her Apple ID, not to her log: it stays on
    const fresh: Settings = { ...DEFAULT_SETTINGS, installedAt: settingsRef.current.installedAt, ...(settingsRef.current.plus?.owned ? { plus: { owned: settingsRef.current.plus.owned } } : {}) };
    db.putSettings(fresh);
    settingsRef.current = fresh;
    healthOn.current = false;
    setSettings(fresh);
    return 'done' as const;
  }, [deleteBackup, endSharing]);

  const value = useMemo<App>(
    () => ({
      settings, updateSettings, days, dayLog, saveDay, todayKey, prediction, plus, snack, showSnack, hideSnack,
      sync: { state: syncState, lastOk: settings.sync?.lastOk }, startSharing, joinFamily, changePartnerCode, stopSharing, deleteBackup, deleteAll, connectHealth,
      viewOnly: settings.sync?.role === 'partner',
    }),
    [settings, updateSettings, days, dayLog, saveDay, todayKey, prediction, plus, snack, showSnack, hideSnack, syncState, startSharing, joinFamily, changePartnerCode, stopSharing, deleteBackup, deleteAll, connectHealth],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): App {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppStateProvider');
  return v;
}
