/**
 * @atlas
 * @kind test
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import { cleanupTouchedTables, createIntegration, createUser } from '@template/db/test';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { fetchIntegrationApiClient } from '#/lib/credentials/fetchIntegrationApiClient';
import { saveCredential } from '#/lib/credentials/saveCredential';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

const createExpiredLogin = async () => {
  const { entity: user } = await createUser();
  const { entity: integration } = await createIntegration({
    ownerModel: 'User',
    userId: user.id,
    provider: 'linear',
    name: 'Linear',
  });
  const credential = await saveCredential({
    resourceModel: 'Integration',
    resourceId: integration.id,
    name: 'Linear',
    method: 'oauth2',
    secret: {
      token: 'access-1',
      oauth: { refreshToken: 'refresh-1', clientId: 'lin-id', clientSecret: 'lin-secret' },
    },
    expiresAt: new Date(Date.now() - 1_000),
  });
  return { integrationId: integration.id, credentialId: credential.id };
};

const fetchCredential = (id: string) => db.credential.findUniqueOrThrow({ where: { id } });

describe('Credential renewal', () => {
  it('renews an expired login once, saves the new tokens, and reuses them', async () => {
    const { integrationId, credentialId } = await createExpiredLogin();
    let calls = 0;
    const send = async () => {
      calls += 1;
      return Response.json({
        access_token: 'access-2',
        refresh_token: 'refresh-2',
        expires_in: 3600,
        token_type: 'Bearer',
      });
    };

    await fetchIntegrationApiClient(integrationId, { send });
    await fetchIntegrationApiClient(integrationId, { send });

    expect(calls).toBe(1);
    const updated = await fetchCredential(credentialId);
    expect(updated.authenticationStatus).toBe('connected');
    const { token, oauth } = await decryptCredential(updated);
    expect([token, oauth?.refreshToken]).toEqual(['access-2', 'refresh-2']);
  });

  it('lets one caller renew and turns the others away to retry', async () => {
    const { integrationId } = await createExpiredLogin();
    let calls = 0;
    const send = async () => {
      calls += 1;
      await Bun.sleep(50);
      return Response.json({
        access_token: 'access-2',
        refresh_token: 'refresh-2',
        expires_in: 3600,
        token_type: 'Bearer',
      });
    };

    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, () => fetchIntegrationApiClient(integrationId, { send })),
    );

    expect(calls).toBe(1);
    expect(attempts.filter(({ status }) => status === 'fulfilled').length).toBeGreaterThan(0);
    await fetchIntegrationApiClient(integrationId, { send });
    expect(calls).toBe(1);
  });

  it('keeps the login when the provider is down, so the retry succeeds', async () => {
    const { integrationId, credentialId } = await createExpiredLogin();
    const down = async () => new Response('unavailable', { status: 503 });
    await expect(fetchIntegrationApiClient(integrationId, { send: down })).rejects.toThrow();
    expect((await fetchCredential(credentialId)).authenticationStatus).toBe('unverified');

    const up = async () =>
      Response.json({
        access_token: 'access-2',
        refresh_token: 'refresh-2',
        expires_in: 3600,
        token_type: 'Bearer',
      });
    await fetchIntegrationApiClient(integrationId, { send: up });
    expect((await decryptCredential(await fetchCredential(credentialId))).token).toBe('access-2');
  });

  it('asks for a new sign-in when the provider rejects the refresh token', async () => {
    const { integrationId, credentialId } = await createExpiredLogin();
    const send = async () => Response.json({ error: 'invalid_grant' }, { status: 400 });

    await expect(fetchIntegrationApiClient(integrationId, { send })).rejects.toThrow(
      'renewal_rejected',
    );
    expect((await fetchCredential(credentialId)).authenticationStatus).toBe('needsAuthentication');
  });

  it('refuses an expired non-renewable credential', async () => {
    const { entity: user } = await createUser();
    const { entity: integration } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'linear',
      name: 'Linear',
    });
    await saveCredential({
      resourceModel: 'Integration',
      resourceId: integration.id,
      name: 'Expired bearer',
      method: 'bearer',
      secret: { token: 'old-token' },
      expiresAt: new Date(Date.now() - 1_000),
    });

    await expect(fetchIntegrationApiClient(integration.id)).rejects.toThrow(
      'authentication_required',
    );
  });

  it('keeps using a still-valid login when pre-expiry renewal fails transiently', async () => {
    const { entity: user } = await createUser();
    const { entity: integration } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'linear',
      name: 'Linear',
    });
    await saveCredential({
      resourceModel: 'Integration',
      resourceId: integration.id,
      name: 'Linear',
      method: 'oauth2',
      secret: {
        token: 'still-valid-token',
        oauth: { refreshToken: 'refresh-1', clientId: 'lin-id', clientSecret: 'lin-secret' },
      },
      expiresAt: new Date(Date.now() + 2 * 60_000),
    });

    const down = async () => new Response('unavailable', { status: 503 });
    const client = await fetchIntegrationApiClient(integration.id, { send: down });
    expect(client.baseUrl).toBeTruthy();
  });
});
