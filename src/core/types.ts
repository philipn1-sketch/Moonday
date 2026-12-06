/** A calendar day on her phone, as "2026-11-07". Days, not timestamps, so time zones never move a period. */
export type DayKey = string;

export type Flow = 'spotting' | 'light' | 'medium' | 'heavy';

/** Everything she can note about one day. Only `date` is required. */
export interface DayLog {
  date: DayKey;
  flow?: Flow;
  symptoms?: string[];
  moods?: string[];
  energy?: 'low' | 'ok' | 'high';
  sleep?: 'poor' | 'ok' | 'good';
  discharge?: 'none' | 'sticky' | 'creamy' | 'watery' | 'eggWhite' | 'unusual';
  sex?: 'protected' | 'unprotected' | 'none';
  drive?: 'low' | 'medium' | 'high';
  digestion?: string[];
  ovulationTest?: 'positive' | 'negative';
  pregnancyTest?: 'positive' | 'negative' | 'faint';
  /** Basal body temperature in degrees Celsius. */
  temperature?: number;
  /** Grams. */
  weight?: number;
  /** Glasses of water. */
  water?: number;
  pillTaken?: boolean;
  note?: string;
  updatedAt?: number;
}

export type Goal = 'track' | 'conceive' | 'pregnant';
export type ThemeName = 'night' | 'day';
export type ThemeChoice = ThemeName | 'system';

export interface Settings {
  name: string;
  goal: Goal;
  /** What she told us when she started, used until her own cycles say otherwise. */
  usualCycle: number;
  usualPeriod: number;
  /** Pregnancy mode: the first day of her last period before the pregnancy. */
  pregnancyStart?: DayKey;
  theme: ThemeChoice;
  units: 'metric' | 'imperial';
  onboarded: boolean;
  reminders: Reminders;
  /** Asks for Face ID or the phone's passcode whenever Moonday opens. */
  lock: boolean;
  plus?: PlusState;
  /** Her period days are written to Apple Health, and ones logged elsewhere are read in. */
  health?: boolean;
  /** Backup and partner sharing, when on. The code never leaves her phones except inside a share she sends. */
  sync?: SyncState;
  /** The highest logging milestone Moonday has asked for a rating at. */
  reviewMilestone?: number;
  /** When Moonday last asked for a rating. */
  reviewLastAsk?: number;
  /** When Moonday first opened on this phone, so it never asks for a rating in the first days. */
  installedAt?: number;
}

export interface SyncState {
  /** On her phones, her backup code. On her partner's phone, the partner code she sent. */
  code: string;
  /** On her phones: the code her partner's copy is under. */
  partnerCode?: string;
  /** Her own phone logs; a partner's phone only views. */
  role: 'owner' | 'partner';
  lastOk?: number;
}

export interface PlusState {
  /** Left from test builds that gave a free week in the app; no longer used (the App Store gives the trial now). */
  trialStartedAt?: number;
  /** What this Apple ID owns: a plan, or Plus for life (no longer sold, kept by anyone who bought it). */
  owned?: 'monthly' | 'yearly' | 'lifetime';
}

/** A time of day, in minutes after midnight. */
export type ClockMinutes = number;

export interface Reminders {
  /** Two days before her period is due. */
  period: boolean;
  /** The first day of her fertile window. */
  fertile: boolean;
  /** Every day at this time, or null for no pill reminder. */
  pill: ClockMinutes | null;
  /** A nudge to log how she feels, every day at this time, or null. */
  log: ClockMinutes | null;
  /** When to send period and fertile reminders. */
  at: ClockMinutes;
  /** Lock screen wording that never mentions periods or fertility. */
  discreet: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  goal: 'track',
  usualCycle: 28,
  usualPeriod: 5,
  theme: 'system',
  units: 'metric',
  onboarded: false,
  // discreet from the start: a reminder on the lock screen says nothing about her period unless she chooses that
  reminders: { period: true, fertile: false, pill: null, log: null, at: 9 * 60, discreet: true },
  lock: false,
};
