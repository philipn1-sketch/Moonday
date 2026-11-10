import nacl from 'tweetnacl';

jest.mock('expo-crypto', () => ({ getRandomBytes: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { _forTests } = require('../vault') as typeof import('../vault');

describe('backup encryption', () => {
  it('turns bytes into text and back without losing any', () => {
    for (const n of [0, 1, 2, 3, 31, 100]) {
      const bytes = new Uint8Array(Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256));
      expect(_forTests.fromB64(_forTests.toB64(bytes))).toEqual(bytes);
    }
  });
  it('opens only with the right key', () => {
    const key = new Uint8Array(32).fill(7);
    const nonce = new Uint8Array(24).fill(1);
    const box = nacl.secretbox(new TextEncoder().encode('{"days":[]}'), nonce, key);
    expect(new TextDecoder().decode(nacl.secretbox.open(box, nonce, key)!)).toBe('{"days":[]}');
    expect(nacl.secretbox.open(box, nonce, new Uint8Array(32).fill(8))).toBeNull();
  });
  it('makes a different address and key from each code, and from the same code used as the other kind', async () => {
    const a = await _forTests.keysFor('ABCD EFGH JKMN PQRS', 'backup');
    const again = await _forTests.keysFor('abcdefghjkmnpqrs', 'backup');
    const asPartner = await _forTests.keysFor('ABCD EFGH JKMN PQRS', 'partner');
    const other = await _forTests.keysFor('ABCD EFGH JKMN PQRT', 'backup');
    expect(a.id).toMatch(/^[0-9a-f]{64}$/);
    expect(a.write).toMatch(/^[0-9a-f]{64}$/);
    expect(again.id).toBe(a.id);
    expect(new Set([a.id, asPartner.id, other.id]).size).toBe(3);
    expect(Array.from(a.key).join()).not.toBe(Array.from(asPartner.key).join());
    // the address, the key and the write key share nothing
    expect(a.id).not.toBe(a.write);
    expect(Array.from(a.key, (x) => x.toString(16).padStart(2, '0')).join('')).not.toBe(a.id);
  });
});
