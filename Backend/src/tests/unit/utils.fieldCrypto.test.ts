import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  createFieldCipher,
  safeEqualHex,
  type FieldCipherConfig,
} from '../../utils/fieldCrypto';

const key = (): string => randomBytes(32).toString('base64');

const makeConfig = (): FieldCipherConfig => ({
  encryptionKeys: { v1: key() },
  activeKeyId: 'v1',
  hmacKey: key(),
});

describe('createFieldCipher', () => {
  it('encrypts with the active key id and decrypts back to the plaintext', () => {
    const cipher = createFieldCipher(makeConfig());

    const encrypted = cipher.encrypt('079203001234');

    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain('079203001234');
    expect(cipher.isEncrypted(encrypted)).toBe(true);
    expect(cipher.decrypt(encrypted)).toBe('079203001234');
  });

  it('uses a random IV so the same plaintext yields different ciphertexts', () => {
    const cipher = createFieldCipher(makeConfig());

    expect(cipher.encrypt('123456789')).not.toBe(cipher.encrypt('123456789'));
  });

  it('decrypts data encrypted with an older key still present in the keyring', () => {
    const oldKey = key();
    const oldCipher = createFieldCipher({
      encryptionKeys: { v1: oldKey },
      activeKeyId: 'v1',
      hmacKey: key(),
    });
    const legacyValue = oldCipher.encrypt('123456789012');

    const rotatedCipher = createFieldCipher({
      encryptionKeys: { v1: oldKey, v2: key() },
      activeKeyId: 'v2',
      hmacKey: key(),
    });

    expect(rotatedCipher.decrypt(legacyValue)).toBe('123456789012');
    expect(rotatedCipher.encrypt('123456789012').startsWith('v2:')).toBe(true);
  });

  it('rejects tampered ciphertext', () => {
    const cipher = createFieldCipher(makeConfig());
    const encrypted = cipher.encrypt('123456789012');
    const [version, payload] = encrypted.split(':') as [string, string];
    const bytes = Buffer.from(payload, 'base64');
    bytes[bytes.length - 1] = (bytes[bytes.length - 1] ?? 0) ^ 0xff;

    expect(() => cipher.decrypt(`${version}:${bytes.toString('base64')}`)).toThrow();
  });

  it('rejects a missing key version', () => {
    const cipher = createFieldCipher(makeConfig());

    expect(() => cipher.decrypt('v9:AAAA')).toThrow(/Missing decryption key/);
  });

  it('produces deterministic blind indexes scoped by the HMAC key', () => {
    const config = makeConfig();
    const first = createFieldCipher(config);
    const second = createFieldCipher(config);

    expect(first.blindIndex('123456789')).toBe(second.blindIndex('123456789'));
    expect(first.blindIndex('123456789')).not.toBe(first.blindIndex('123456788'));
    expect(first.blindIndex('123456789')).toMatch(/^[a-f0-9]{64}$/);
  });

  it('validates key material size and active key id', () => {
    expect(() =>
      createFieldCipher({
        encryptionKeys: { v1: Buffer.from('short').toString('base64') },
        activeKeyId: 'v1',
        hmacKey: key(),
      }),
    ).toThrow(/32 bytes/);

    expect(() =>
      createFieldCipher({
        encryptionKeys: { v1: key() },
        activeKeyId: 'v2',
        hmacKey: key(),
      }),
    ).toThrow(/not configured/);
  });
});

describe('safeEqualHex', () => {
  it('compares equal digests and rejects different lengths', () => {
    expect(safeEqualHex('abcd', 'abcd')).toBe(true);
    expect(safeEqualHex('abcd', 'abce')).toBe(false);
    expect(safeEqualHex('abcd', 'abcde')).toBe(false);
  });
});
