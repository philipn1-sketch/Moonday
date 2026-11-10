import { scryptAsync } from '@noble/hashes/scrypt';
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import nacl from 'tweetnacl';

import { cleanCode, cleanVault, CODE_BYTES, type Vault } from '../core/sync';

/**
 * End to end encryption for the backup and the partner's copy.
 *
 * A code is stretched, slowly on purpose, into three things: the address the server files the copy under, the
 * key that locks it, and (from her backup code only) the write key. The address and, when writing, the write
 * key are all that is ever sent. The stretching makes guessing codes from a stolen address hopeless; the write
 * key means a partner, who has only the partner code, can read their copy but never change or delete anything.
 */
const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
export const vaultAvailable = URL !== '' && KEY !== '';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return s;
}
function fromB64(s: string): Uint8Array {
  const clean = s.replace(/=+$/, '');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n = [0, 1, 2, 3].reduce((acc, j) => (acc << 6) | (i + j < clean.length ? B64.indexOf(clean[i + j]) : 0), 0);
    out.push((n >> 16) & 255);
    if (i + 2 < clean.length) out.push((n >> 8) & 255);
    if (i + 3 < clean.length) out.push(n & 255);
  }
  return new Uint8Array(out);
}
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((b) => parseInt(b, 16)));

/** Whose copy a code opens. The two are stretched apart, so one code never doubles as the other. */
export type Kind = 'backup' | 'partner';
interface Keys {
  id: string;
  key: Uint8Array;
  /** Proves to the server that this phone may change or delete her copies. From a backup code only. */
  write: string;
}

/** About a second of work on a phone for each guess, and 32 MB of memory: far too dear to try codes in bulk. */
const WORK = { N: 2 ** 15, r: 8, p: 1, dkLen: 96, asyncTick: 12 } as const;
const stretched = new Map<string, Promise<Keys>>();

/** Stretched once per code, then remembered in the phone's keychain so opening Moonday never waits on it again. */
function keysFor(code: string, kind: Kind): Promise<Keys> {
  const c = cleanCode(code);
  const slot = `moonday.keys.${kind}.${c}`;
  let p = stretched.get(slot);
  if (!p) {
    p = (async () => {
      try {
        const kept = await SecureStore.getItemAsync(slot);
        if (kept && /^[0-9a-f]{192}$/.test(kept)) return split(fromHex(kept));
      } catch {
        // no keychain (the web preview, tests): work it out again
      }
      const bytes = await scryptAsync(c, `moonday ${kind} v2`, WORK);
      SecureStore.setItemAsync(slot, toHex(bytes), { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }).catch(() => {});
      return split(bytes);
    })();
    stretched.set(slot, p);
    p.catch(() => stretched.delete(slot));
  }
  return p;
}
const split = (b: Uint8Array): Keys => ({ id: toHex(b.slice(0, 32)), key: b.slice(32, 64), write: toHex(b.slice(64, 96)) });

/** Drops what was remembered for a code that is no longer in use on this phone. */
export function forgetKeys(code: string, kind: Kind): void {
  const slot = `moonday.keys.${kind}.${cleanCode(code)}`;
  stretched.delete(slot);
  SecureStore.deleteItemAsync(slot).catch(() => {});
}

async function rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`${name} ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** The copy a code opens, decrypted and checked, or null when there is none. Throws when it can't be reached. */
export async function fetchVault(code: string, kind: Kind): Promise<Vault | null> {
  const { id, key } = await keysFor(code, kind);
  const r = await rpc<{ box: string; nonce: string; sharedAt?: number } | null>('moonday_get', { vault: id });
  if (!r) return null;
  const opened = nacl.secretbox.open(fromB64(r.box), fromB64(r.nonce), key);
  if (!opened) throw new Error('could not decrypt');
  return { ...cleanVault(JSON.parse(new TextDecoder().decode(opened))), sharedAt: typeof r.sharedAt === 'number' ? r.sharedAt : 0 };
}

/**
 * Encrypts and sends a copy: her backup under her backup code, or her partner's copy under the partner code.
 * Either way it is her backup code that signs for it. Throws when the server did not take it.
 */
export async function storeVault(backupCode: string, v: Vault, partnerCode?: string): Promise<void> {
  const owner = await keysFor(backupCode, 'backup');
  const to = partnerCode ? await keysFor(partnerCode, 'partner') : owner;
  const nonce = getRandomBytes(nacl.secretbox.nonceLength);
  const box = nacl.secretbox(new TextEncoder().encode(JSON.stringify(v)), nonce, to.key);
  const kept = await rpc<boolean>('moonday_put', { vault: to.id, box: toB64(box), nonce: toB64(nonce), write_key: owner.write });
  if (kept !== true) throw new Error('copy not kept');
}

/** Deletes her backup, or her partner's copy when a partner code is given. True when it is gone. */
export async function deleteVault(backupCode: string, partnerCode?: string): Promise<boolean> {
  const owner = await keysFor(backupCode, 'backup');
  const at = partnerCode ? await keysFor(partnerCode, 'partner') : owner;
  await rpc<boolean>('moonday_delete', { vault: at.id, write_key: owner.write });
  // gone means nothing is there now, whether this call removed it or it was already removed
  return (await rpc<unknown>('moonday_get', { vault: at.id })) === null;
}

export const newCodeBytes = () => getRandomBytes(CODE_BYTES);
export const _forTests = { toB64, fromB64, keysFor };
