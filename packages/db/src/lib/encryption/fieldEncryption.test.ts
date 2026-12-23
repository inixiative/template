import { beforeEach, describe, expect, it } from 'bun:test';
import { decryptField, encryptField } from '@template/db/lib/encryption/fieldEncryption';
import { setEnvOverride } from '@template/shared/utils';

describe('encryption helpers', () => {
  const testKey1Base64 = Buffer.from('12345678901234567890123456789012', 'utf8').toString('base64');
  const testKey2Base64 = Buffer.from('abcdefghijklmnopqrstuvwxyz123456', 'utf8').toString('base64');

  const mockRecord = { id: 'test-id-123', organizationId: 'org-456', secrets: {} };

  beforeEach(() => {
    setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '1');
    setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_CURRENT', testKey1Base64);
  });

  describe('encryptField', () => {
    it('encrypts data and returns field mapping', async () => {
      const record = {
        ...mockRecord,
        secrets: { clientId: 'test-client', clientSecret: 'secret' },
      };
      const result = await encryptField('authProvider', 'secrets', record);

      expect(result).toHaveProperty('encryptedSecrets');
      expect(result).toHaveProperty('encryptedSecretsMetadata');
      expect(result).toHaveProperty('encryptedSecretsKeyVersion', 1);
      expect(result.encryptedSecretsMetadata).toHaveProperty('iv');
      expect(result.encryptedSecretsMetadata).toHaveProperty('authTag');
    });

    it.each([
      ['id', { id: 'another-id' }],
      ['organization', { organizationId: 'another-org' }],
    ])('binds the ciphertext to the record: it does not decrypt under another %s', async (_, other) => {
      const encrypted = await encryptField('authProvider', 'secrets', {
        ...mockRecord,
        secrets: { value: 'test' },
      });

      expect(
        await decryptField('authProvider', 'secrets', { ...mockRecord, ...encrypted }),
      ).toEqual({ value: 'test' });
      await expect(
        decryptField('authProvider', 'secrets', { ...mockRecord, ...encrypted, ...other }),
      ).rejects.toThrow();
    });

    it('includes current version in result', async () => {
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '2');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', testKey2Base64);

      const record = { ...mockRecord, secrets: { value: 'test' } };
      const result = await encryptField('authProvider', 'secrets', record);
      expect(result.encryptedSecretsKeyVersion).toBe(2);
    });
  });

  describe('decryptField', () => {
    it('decrypts field data', async () => {
      const originalData = { clientId: 'test', clientSecret: 'secret' };
      const encryptRecord = { ...mockRecord, secrets: originalData };
      const encrypted = await encryptField('authProvider', 'secrets', encryptRecord);

      const record = {
        ...mockRecord,
        encryptedSecrets: encrypted.encryptedSecrets,
        encryptedSecretsMetadata: encrypted.encryptedSecretsMetadata,
        encryptedSecretsKeyVersion: encrypted.encryptedSecretsKeyVersion,
      };

      const decrypted = await decryptField('authProvider', 'secrets', record);
      expect(decrypted).toEqual(originalData);
    });

    it('decrypts data encrypted with previous key', async () => {
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '1');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_CURRENT', testKey2Base64);
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', undefined);

      const originalData = { value: 'old-data' };
      const encryptRecord = { ...mockRecord, secrets: originalData };
      const encrypted = await encryptField('authProvider', 'secrets', encryptRecord);

      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '2');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_CURRENT', testKey1Base64);
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', testKey2Base64);

      const record = {
        ...mockRecord,
        encryptedSecrets: encrypted.encryptedSecrets,
        encryptedSecretsMetadata: encrypted.encryptedSecretsMetadata,
        encryptedSecretsKeyVersion: encrypted.encryptedSecretsKeyVersion,
      };

      const decrypted = await decryptField('authProvider', 'secrets', record);
      expect(decrypted).toEqual(originalData);
    });
  });

  describe('roundtrip', () => {
    it('encrypts and decrypts complex nested objects', async () => {
      const complexData = {
        oauth: { clientId: 'id', clientSecret: 'secret', scopes: ['read', 'write'] },
        saml: { metadata: { url: 'https://example.com' }, domains: ['a.com', 'b.com'] },
      };

      const encryptRecord = { ...mockRecord, secrets: complexData };
      const encrypted = await encryptField('authProvider', 'secrets', encryptRecord);
      const record = {
        ...mockRecord,
        ...encrypted,
      };
      const decrypted = await decryptField('authProvider', 'secrets', record);

      expect(decrypted).toEqual(complexData);
    });
  });
});
