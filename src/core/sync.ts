import type { DayLog, Settings } from './types';

/**
 * Backup and partner sharing keep two encrypted copies online, each under its own code (see services/vault.ts).
 *
 * Her backup holds her whole log and is opened with her backup code, which stays with her: it is what brings
 * everything back on a new phone. Her partner's copy holds only her period days and the few settings needed to
 * show her phase, next period and fertile window, and is opened with the partner code she sends. Neither code
 * can be worked out from the other, and only a phone holding her backup code can change or delete either copy.
 */
export interface Vault {
  version: 2;
  days: DayLog[];
  shared: SharedSettings;
  /** Inside her backup only: the code her partner's copy is under, so a new phone of hers keeps it going. */
  partnerCode?: string;
  /** When the server last took it. */
  sharedAt: number;
}

export type SharedSettings = Pick<Settings, 'name' | 'goal' | 'usualCycle' | 'usualPeriod' | 'pregnancyStart'>;

export const sharedOf = (s: Settings): SharedSettings => ({
  name: s.name, goal: s.goal, usualCycle: s.usualCycle, usualPeriod: s.usualPeriod, pregnancyStart: s.pregnancyStart,
});

/** What her partner's phone is given: which days were period days, and nothing else she logged. */
export const partnerDays = (days: DayLog[]): DayLog[] =>
  days.filter((d) => d.flow).map((d) => ({ date: d.date, flow: d.flow, updatedAt: d.updatedAt }));

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A backup as it comes off the wire is only trusted as far as its shape: anything that is not a day is dropped,
 * and no edit may claim to come from the future, where it would beat every real edit for good.
 */
export function cleanVault(raw: unknown, now = Date.now()): Vault {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Vault>;
  const days = (Array.isArray(v.days) ? v.days : [])
    .filter((d): d is DayLog => !!d && typeof d === 'object' && typeof d.date === 'string' && DAY_KEY.test(d.date))
    .map((d) => ({ ...d, updatedAt: Math.min(typeof d.updatedAt === 'number' && isFinite(d.updatedAt) ? d.updatedAt : 0, now) }));
  const sh = (v.shared && typeof v.shared === 'object' ? v.shared : {}) as Partial<SharedSettings>;
  const shared = {} as SharedSettings;
  if (typeof sh.name === 'string') shared.name = sh.name.slice(0, 80);
  if (sh.goal === 'track' || sh.goal === 'conceive' || sh.goal === 'pregnant') shared.goal = sh.goal;
  if (typeof sh.usualCycle === 'number' && sh.usualCycle >= 15 && sh.usualCycle <= 90) shared.usualCycle = Math.round(sh.usualCycle);
  if (typeof sh.usualPeriod === 'number' && sh.usualPeriod >= 1 && sh.usualPeriod <= 15) shared.usualPeriod = Math.round(sh.usualPeriod);
  if (typeof sh.pregnancyStart === 'string' && DAY_KEY.test(sh.pregnancyStart)) shared.pregnancyStart = sh.pregnancyStart;
  const partnerCode = typeof v.partnerCode === 'string' && isCode(v.partnerCode) ? cleanCode(v.partnerCode) : undefined;
  return { version: 2, days, shared, ...(partnerCode ? { partnerCode } : {}), sharedAt: typeof v.sharedAt === 'number' ? v.sharedAt : 0 };
}

/** Day by day, the newer edit wins; a day only one phone has is kept. */
export function mergeDays(a: DayLog[], b: DayLog[]): DayLog[] {
  const out = new Map<string, DayLog>();
  for (const d of [...a, ...b]) {
    const have = out.get(d.date);
    if (!have || (d.updatedAt ?? 0) > (have.updatedAt ?? 0)) out.set(d.date, d);
  }
  return [...out.values()].sort((x, y) => (x.date < y.date ? -1 : 1));
}

/** A cleared day is kept as an empty entry with a time, so the clearing reaches the other phone too. */
export const isEmptyDay = (d: DayLog): boolean =>
  Object.entries(d).every(([k, v]) => k === 'date' || k === 'updatedAt' || v === undefined || (Array.isArray(v) && v.length === 0));

/** Sixteen letters and digits without look alikes (no 0, O, 1, I, L), shown in groups of four. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 16;
/** How many random bytes to ask for, so enough are left after the uneven ones are set aside. */
export const CODE_BYTES = 48;

/** Every character is equally likely: a byte that would favour the first letters of the alphabet is skipped. */
export function makeCode(random: Uint8Array): string {
  const fair = 256 - (256 % ALPHABET.length);
  const picked = Array.from(random).filter((b) => b < fair).slice(0, CODE_LENGTH);
  if (picked.length < CODE_LENGTH) throw new Error('not enough random bytes for a code');
  return picked.map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const isCode = (s: string): boolean => cleanCode(s).length === CODE_LENGTH && [...cleanCode(s)].every((c) => ALPHABET.includes(c));
export const showCode = (c: string): string => cleanCode(c).match(/.{1,4}/g)?.join(' ') ?? c;
