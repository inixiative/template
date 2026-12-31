import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import { validateEncryptionVersions } from '@template/db/lib/encryption/validation';
import { cleanupTouchedTables, createAuthProvider } from '@template/db/test';
import { setEnvOverride } from '@template/shared/utils';

describe('validateEncryptionVersions', () => {
  const testKey1Base64 = Buffer.from('12345678901234567890123456789012', 'utf8').toString('base64');
  const testKey2Base64 = Buffer.from('abcdefghijklmnopqrstuvwxyz123456', 'utf8').toString('base64');

  beforeEach(() => {});

  beforeEach(() => {
    setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '1');
    setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_CURRENT', testKey1Base64);
    setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', undefined);
    setEnvOverride('TWO_FACTOR_SECRET_ENCRYPTION_VERSION', '1');
    setEnvOverride('TWO_FACTOR_SECRET_ENCRYPTION_KEY_CURRENT', testKey1Base64);
    setEnvOverride('TWO_FACTOR_SECRET_ENCRYPTION_KEY_PREVIOUS', undefined);
    setEnvOverride('INTEGRATION_SECRETS_ENCRYPTION_VERSION', '1');
    setEnvOverride('INTEGRATION_SECRETS_ENCRYPTION_KEY_CURRENT', testKey1Base64);
    setEnvOverride('INTEGRATION_SECRETS_ENCRYPTION_KEY_PREVIOUS', undefined);
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  describe('env var validation', () => {
    it('requires previous key when version > 1', async () => {
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '2');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', undefined);

      await expect(validateEncryptionVersions(db)).rejects.toThrow(
        'Previous key required when version > 1',
      );
    });

    it('accepts version 1 without previous key', async () => {
      await expect(validateEncryptionVersions(db)).resolves.toBeUndefined();
    });
  });

  describe('version validation rules', () => {
    it('detects version downgrade (env < DB max)', async () => {
      await createAuthProvider({ encryptedSecretsKeyVersion: 2 });

      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '1');
      const refusal = validateEncryptionVersions(db);
      await expect(refusal).rejects.toThrow('Version downgrade detected');
      await expect(refusal).rejects.toThrow('Env version 1 < DB max version 2');
    });

    it('detects version jump too large', async () => {
      await createAuthProvider({ encryptedSecretsKeyVersion: 1 });

      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '3');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', testKey2Base64);

      const refusal = validateEncryptionVersions(db);
      await expect(refusal).rejects.toThrow('Version jump too large');
      await expect(refusal).rejects.toThrow('can only increment by 1');
    });

    it('prevents version bump when not all records on latest', async () => {
      await createAuthProvider({ encryptedSecretsKeyVersion: 1 });
      await createAuthProvider({ encryptedSecretsKeyVersion: 2 });

      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '3');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', testKey2Base64);

      const refusal = validateEncryptionVersions(db);
      await expect(refusal).rejects.toThrow('Cannot bump version');
      await expect(refusal).rejects.toThrow('All records must be on version 2');
    });

    it('detects too many versions (>2)', async () => {
      await createAuthProvider({ encryptedSecretsKeyVersion: 1 });
      await createAuthProvider({ encryptedSecretsKeyVersion: 2 });
      await createAuthProvider({ encryptedSecretsKeyVersion: 3 });

      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '3');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', testKey2Base64);

      await expect(validateEncryptionVersions(db)).rejects.toThrow('Too many versions');
    });

    it('allows version increment by 1', async () => {
      await createAuthProvider({ encryptedSecretsKeyVersion: 1 });

      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '2');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', testKey2Base64);

      await expect(validateEncryptionVersions(db)).resolves.toBeUndefined();
    });

    it('allows 2 versions during migration', async () => {
      await createAuthProvider({ encryptedSecretsKeyVersion: 1 });
      await createAuthProvider({ encryptedSecretsKeyVersion: 2 });

      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_VERSION', '2');
      setEnvOverride('AUTH_PROVIDER_SECRETS_ENCRYPTION_KEY_PREVIOUS', testKey2Base64);

      await expect(validateEncryptionVersions(db)).resolves.toBeUndefined();
    });
  });
});
