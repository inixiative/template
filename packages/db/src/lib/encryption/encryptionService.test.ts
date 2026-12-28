import { beforeEach, describe, expect, it } from 'bun:test';
import {
  type Encryption,
  makeEncryptionService,
} from '@template/db/lib/encryption/encryptionService';
import type { EncryptionKeyring } from '@template/db/lib/encryption/types';

describe('makeEncryptionService', () => {
  const testKey1Base64 = Buffer.from('12345678901234567890123456789012', 'utf8').toString('base64');
  const testKey2Base64 = Buffer.from('abcdefghijklmnopqrstuvwxyz123456', 'utf8').toString('base64');

  let service: Encryption;
  let keyring: EncryptionKeyring;

  beforeEach(() => {
    keyring = { currentVersion: 1, currentKey: testKey1Base64 };
    service = makeEncryptionService(keyring);
  });

  describe('keyring validation', () => {
    it('rejects invalid current key length', () => {
      const shortKey = Buffer.from('short', 'utf8').toString('base64');
      expect(() => makeEncryptionService({ currentVersion: 1, currentKey: shortKey })).toThrow(
        'Current key must be exactly 32 bytes',
      );
    });

    it('rejects invalid previous key length', () => {
      const shortKey = Buffer.from('short', 'utf8').toString('base64');
      expect(() =>
        makeEncryptionService({
          currentVersion: 2,
          currentKey: testKey1Base64,
          previousVersion: 1,
          previousKey: shortKey,
        }),
      ).toThrow('Previous key must be exactly 32 bytes');
    });
  });

  describe('encrypt', () => {
    it('produces different ciphertext for same plaintext (random IV)', () => {
      const a = service.encrypt('same-data', 'aad');
      const b = service.encrypt('same-data', 'aad');
      expect(a.ciphertext).not.toBe(b.ciphertext);
      expect(a.iv).not.toBe(b.iv);
    });
  });

  describe('decrypt', () => {
    it('round-trips string', () => {
      const encrypted = service.encrypt('secret-data', 'aad');
      expect(service.decrypt(encrypted, 'aad')).toBe('secret-data');
    });

    it('round-trips object', () => {
      const data = { clientId: 'id', clientSecret: 'secret' };
      const encrypted = service.encrypt(data, 'aad');
      expect(service.decrypt(encrypted, 'aad')).toEqual(data);
    });

    it('decrypts data encrypted with previous key', () => {
      const old = makeEncryptionService({ currentVersion: 1, currentKey: testKey2Base64 });
      const encrypted = old.encrypt('old-data', 'aad');

      const next = makeEncryptionService({
        currentVersion: 2,
        currentKey: testKey1Base64,
        previousVersion: 1,
        previousKey: testKey2Base64,
      });
      expect(next.decrypt(encrypted, 'aad')).toBe('old-data');
    });

    it.each([
      ['newer than the current key', 3],
      ['older than the previous key', 0],
    ])('names the version when the value is %s', (_, version) => {
      const rotated = makeEncryptionService({
        currentVersion: 2,
        currentKey: testKey1Base64,
        previousVersion: 1,
        previousKey: testKey2Base64,
      });
      const encrypted = { ...rotated.encrypt('data', 'aad'), version };

      expect(() => rotated.decrypt(encrypted, 'aad')).toThrow(
        `No key for encryption version ${version} (current version 2)`,
      );
    });

    it('names the version when the env is rolled back past a rotated value', () => {
      const encrypted = { ...service.encrypt('data', 'aad'), version: 2 };

      expect(() => service.decrypt(encrypted, 'aad')).toThrow(
        'No key for encryption version 2 (current version 1)',
      );
    });

    it('throws on tampered ciphertext', () => {
      const encrypted = service.encrypt('data', 'aad');
      expect(() => service.decrypt({ ...encrypted, ciphertext: 'AAAAAAAAAA' }, 'aad')).toThrow();
    });

    it('throws on wrong AAD', () => {
      const encrypted = service.encrypt('data', 'correct-aad');
      expect(() => service.decrypt(encrypted, 'wrong-aad')).toThrow();
    });

    it('throws when no keys can decrypt', () => {
      const encrypted = service.encrypt('data', 'aad');
      const other = makeEncryptionService({ currentVersion: 1, currentKey: testKey2Base64 });
      expect(() => other.decrypt(encrypted, 'aad')).toThrow();
    });
  });

  describe('key rotation', () => {
    it('always encrypts with current key version', () => {
      const v2 = makeEncryptionService({
        currentVersion: 2,
        currentKey: testKey1Base64,
        previousVersion: 1,
        previousKey: testKey2Base64,
      });
      expect(v2.encrypt('data', 'aad').version).toBe(2);
    });
  });
});
