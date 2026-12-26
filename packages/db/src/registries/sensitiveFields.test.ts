import { describe, expect, it } from 'bun:test';
import {
  maskSensitiveFields,
  maskSensitiveFieldsInChangeDiff,
  maskSensitiveFieldsInPayload,
  SENSITIVE_FIELDS,
  sensitiveFieldsOf,
  WEBHOOK_EXCLUDED_FIELDS,
} from '@template/db/registries';

describe('SENSITIVE_FIELDS', () => {
  it('folds in encrypted columns from the encryption registry', () => {
    expect(SENSITIVE_FIELDS.AuthProvider).toContain('encryptedSecrets');
    expect(SENSITIVE_FIELDS.AuthProvider).toContain('encryptedSecretsMetadata');
    expect(SENSITIVE_FIELDS.AuthProvider).toContain('encryptedSecretsKeyVersion');
  });
});

describe('sensitiveFieldsOf', () => {
  it('returns [] for a model with no sensitive fields', () => {
    expect(sensitiveFieldsOf('UnknownModel')).toEqual([]);
  });
});

describe('maskSensitiveFields', () => {
  it('masks Account password, keeps the rest', () => {
    const result = maskSensitiveFields('Account', {
      id: '1',
      password: 'secret',
      providerId: 'google',
    });
    expect(result.password).toBe('[MASKED]');
    expect(result.providerId).toBe('google');
  });

  it('masks AuthProvider encrypted columns', () => {
    const result = maskSensitiveFields('AuthProvider', { id: '1', encryptedSecrets: 'cipher' });
    expect(result.encryptedSecrets).toBe('[MASKED]');
  });

  it('leaves a non-sensitive model untouched', () => {
    const data = { id: '1', slug: 'x' };
    expect(maskSensitiveFields('Organization', data)).toEqual(data);
  });
});

describe('maskSensitiveFieldsInChangeDiff', () => {
  it('masks both sides of a sensitive change but keeps the key (records THAT it changed)', () => {
    const changes = { keyHash: { before: 'a', after: 'b' }, name: { before: 'x', after: 'y' } };
    const result = maskSensitiveFieldsInChangeDiff('Token', changes);
    expect(result.keyHash).toEqual({ before: '[MASKED]', after: '[MASKED]' });
    expect(result.name).toEqual({ before: 'x', after: 'y' });
  });
});

describe('maskSensitiveFieldsInPayload', () => {
  it('recursively masks sensitive keys anywhere in a payload', () => {
    const payload = {
      userId: '1',
      account: { password: 'secret', email: 'a@b.c' },
      items: [{ keyHash: 'h' }],
      provider: { encryptedSecrets: 'cipher' },
    };
    const result = maskSensitiveFieldsInPayload(payload);
    expect(result.account.password).toBe('[MASKED]');
    expect(result.account.email).toBe('a@b.c');
    expect(result.items[0].keyHash).toBe('[MASKED]');
    expect(result.provider.encryptedSecrets).toBe('[MASKED]');
    expect(result.userId).toBe('1');
  });
});

describe('OAuth account credentials', () => {
  it('masks OAuth credentials in account records, diffs and nested event payloads', () => {
    const tokens = {
      accessToken: 'synthetic-access',
      refreshToken: 'synthetic-refresh',
      idToken: 'synthetic-id',
    };
    for (const result of [
      maskSensitiveFields('Account', tokens),
      maskSensitiveFieldsInPayload({ accounts: [tokens] }).accounts[0],
    ])
      for (const key of Object.keys(tokens))
        expect(result[key as keyof typeof tokens]).toBe('[MASKED]');
    expect(
      maskSensitiveFieldsInChangeDiff('Account', { refreshToken: { before: 'old', after: 'new' } }),
    ).toEqual({
      refreshToken: { before: '[MASKED]', after: '[MASKED]' },
    });
    expect(WEBHOOK_EXCLUDED_FIELDS.Account).toEqual(expect.arrayContaining(Object.keys(tokens)));
    expect(tokens.accessToken).toBe('synthetic-access');
  });
});
