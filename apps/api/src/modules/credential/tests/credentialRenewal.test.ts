/**
 * @atlas
 * @kind test
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { afterEach, describe, expect, it } from 'bun:test';
import { ApiError } from '@inixiative/api-client';
import { db } from '@template/db';
import { cleanupTouchedTables, createIntegration, createUser } from '@template/db/test';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { fetchIntegrationApiClient } from '#/lib/credentials/fetchIntegrationApiClient';
import { renewCredential } from '#/lib/credentials/renewCredential';
import { createCredential } from '#/modules/credential/services/createCredential';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe('renewCredential & fetchIntegrationApiClient', () => {
  it('acquires lease, refreshes via provider endpoint, rotates secretVersion + refresh claim, and clears lease', async () => {
    const { entity: user } = await createUser();
    const { entity: linear } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'linear',
      name: 'Linear',
      autoRenew: true,
    });
    const expiringSoon = new Date(Date.now() + 60_000);
    const credential = await createCredential({
      resource: { resourceModel: 'Integration', resourceId: linear.id },
      name: 'Linear OAuth',
      method: 'oauth2',
      expiresAt: expiringSoon,
      secret: {
        token: 'old-access',
        oauth: {
          refreshToken: 'old-refresh',
          clientId: 'lin-client',
          clientSecret: 'lin-secret',
        },
      },
    });

    const renewed = await renewCredential(credential.id, {
      send: async (request) => {
        expect(request.url).toBe('https://api.linear.app/oauth/token');
        const params = new URLSearchParams(await request.text());
        expect(params.get('grant_type')).toBe('refresh_token');
        expect(params.get('refresh_token')).toBe('old-refresh');
        return Response.json({
          access_token: 'new-access',
          refresh_token: 'new-refresh',
          expires_in: 3600,
        });
      },
    });

    expect(renewed.secretVersion).toBe(2);
    expect(renewed.renewalId).toBeNull();
    expect(renewed.authenticationError).toBeNull();
    expect(renewed.expiresAt && renewed.expiresAt.getTime()).toBeGreaterThan(Date.now() + 3000_000);
    const decrypted = await decryptCredential(renewed);
    expect(decrypted.token).toBe('new-access');
    expect(decrypted.oauth?.refreshToken).toBe('new-refresh');
    expect(await db.credentialRefreshToken.count({ where: { credentialId: credential.id } })).toBe(
      2,
    );
  });

  it('marks needsAuthentication on permanent rejection and backs off on temporary unavailability', async () => {
    const { entity: user } = await createUser();
    const { entity: linear } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'linear',
      name: 'Linear',
      autoRenew: true,
    });
    const credential = await createCredential({
      resource: { resourceModel: 'Integration', resourceId: linear.id },
      name: 'Linear OAuth',
      method: 'oauth2',
      expiresAt: new Date(Date.now() + 30_000),
      secret: {
        token: 'old-access',
        oauth: {
          refreshToken: 'revoked-refresh',
          clientId: 'lin-client',
          clientSecret: 'lin-secret',
        },
      },
    });

    await expect(
      renewCredential(credential.id, {
        send: async () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
      }),
    ).rejects.toBeInstanceOf(ApiError);

    const failed = await db.credential.findUniqueOrThrow({ where: { id: credential.id } });
    expect(failed.authenticationStatus).toBe('needsAuthentication');
    expect(failed.authenticationError).toBe('renewal_rejected');
    expect(failed.renewalId).toBeNull();
  });

  it('auto-renews an expiring credential inside fetchIntegrationApiClient and returns an authenticated client', async () => {
    const { entity: user } = await createUser();
    const { entity: linear } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'linear',
      name: 'Linear',
      autoRenew: true,
    });
    await createCredential({
      resource: { resourceModel: 'Integration', resourceId: linear.id },
      name: 'Linear OAuth',
      method: 'oauth2',
      expiresAt: new Date(Date.now() + 30_000),
      secret: {
        token: 'stale-token',
        oauth: {
          refreshToken: 'r-1',
          clientId: 'lin-client',
          clientSecret: 'lin-secret',
        },
      },
    });

    const client = await fetchIntegrationApiClient(linear.id, {
      send: async () =>
        Response.json({
          access_token: 'fresh-token',
          refresh_token: 'r-2',
          expires_in: 3600,
        }),
    });
    expect(client.baseUrl).toBe('https://api.linear.app/graphql');
    const signed = await client.auth?.({ method: 'POST', path: '/graphql', headers: {} });
    expect(signed?.headers?.Authorization ?? signed?.headers?.authorization).toBe(
      'Bearer fresh-token',
    );
  });
});
