/**
 * @atlas
 * @kind test
 * @partOf feature:credentials
 * @uses infrastructure:prisma, primitive:authz
 */
import { afterEach, describe, expect, it } from 'bun:test';
import { db, revive } from '@template/db';
import {
  cleanupTouchedTables,
  createIntegration,
  createIntegrationFamily,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { app } from '#/app';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { fetchIntegrationCredential } from '#/lib/credentials/fetchIntegrationCredential';
import { createCredential } from '#/modules/credential/services/createCredential';
import { createUserJwt } from '#tests/utils/createUserJwt';
import { get, parseSuccessBody, patch, post } from '#tests/utils/request';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

const authHeaders = async (userId: string) => {
  const { authorization } = await createUserJwt(
    await db.user.findUniqueOrThrow({ where: { id: userId } }),
  );
  return { authorization };
};

describe('Credential CRUD, ReBAC, redaction, and lifecycle', () => {
  it('encrypts secrets at rest, redacts them in every response, and rotates version on update', async () => {
    const { entity: user } = await createUser();
    const { entity: integration } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'linear',
      name: 'Linear',
    });
    const headers = await authHeaders(user.id);

    const createdRes = await app.fetch(
      post(
        `/api/v1/integration/${integration.id}/credentials`,
        {
          name: 'Linear key',
          method: 'apiKey',
          secret: { token: 'lin_api_top_secret_1' },
          grantedScopes: ['read'],
        },
        headers,
      ),
    );
    expect(createdRes.status).toBe(201);
    expect(createdRes.headers.get('cache-control')).toBe('no-store');
    const createdBody = await parseSuccessBody<Record<string, unknown>>(createdRes);
    const credentialId = String(createdBody.data.id);
    expect(createdBody.data.encryptedSecrets).toBeUndefined();
    expect(createdBody.data.encryptedSecretsMetadata).toBeUndefined();
    expect(createdBody.data.encryptedSecretsKeyVersion).toBeUndefined();
    expect(createdBody.data.secretVersion).toBe(1);

    const stored = await db.credential.findUniqueOrThrow({ where: { id: credentialId } });
    expect(stored.encryptedSecrets).not.toContain('lin_api_top_secret_1');
    expect((await decryptCredential(stored)).token).toBe('lin_api_top_secret_1');

    const listedRes = await app.fetch(
      get(`/api/v1/integration/${integration.id}/credentials`, headers),
    );
    expect(listedRes.status).toBe(200);
    expect(listedRes.headers.get('cache-control')).toBe('no-store');
    const listedBody = await parseSuccessBody<Array<Record<string, unknown>>>(listedRes);
    expect(listedBody.data).toHaveLength(1);
    expect(listedBody.data[0]?.encryptedSecrets).toBeUndefined();

    const updatedRes = await app.fetch(
      patch(
        `/api/v1/credential/${credentialId}`,
        { name: 'Rotated key', secret: { token: 'lin_api_top_secret_2' } },
        headers,
      ),
    );
    expect(updatedRes.status).toBe(200);
    const updatedBody = await parseSuccessBody<Record<string, unknown>>(updatedRes);
    expect(updatedBody.data.name).toBe('Rotated key');
    expect(updatedBody.data.secretVersion).toBe(2);
    expect(updatedBody.data.encryptedSecrets).toBeUndefined();

    const updatedStored = await db.credential.findUniqueOrThrow({ where: { id: credentialId } });
    expect((await decryptCredential(updatedStored)).token).toBe('lin_api_top_secret_2');
  });

  it('enforces ReBAC manage permission across owners and IntegrationFamily credentials', async () => {
    const { entity: owner } = await createUser();
    const { entity: member } = await createUser();
    const { entity: org } = await createOrganization();
    await createOrganizationUser({ organizationId: org.id, userId: owner.id, role: 'owner' });
    await createOrganizationUser({ organizationId: org.id, userId: member.id, role: 'member' });
    const { entity: space } = await createSpace({ organizationId: org.id });
    await createSpaceUser({
      organizationId: org.id,
      spaceId: space.id,
      userId: member.id,
      role: 'member',
    });

    const { entity: orgIntegration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: org.id,
      provider: 'slack',
      name: 'Org Slack',
    });
    const { entity: spaceIntegration } = await createIntegration({
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
      provider: 'linear',
      name: 'Space Linear',
    });
    const { entity: family } = await createIntegrationFamily({
      ownerModel: 'Organization',
      organizationId: org.id,
      key: 'google',
      name: 'Org Google',
    });
    await createCredential({
      resource: { resourceModel: 'IntegrationFamily', resourceId: family.id },
      name: 'Google grant',
      method: 'oauth2',
      secret: { token: 'goog-access', oauth: { refreshToken: 'goog-refresh' } },
    });

    const ownerHeaders = await authHeaders(owner.id);
    const memberHeaders = await authHeaders(member.id);

    // Non-managing member is denied on org integration, space integration, and org family credentials.
    expect(
      (
        await app.fetch(
          post(
            `/api/v1/integration/${orgIntegration.id}/credentials`,
            { name: 'Nope', method: 'bearer', secret: { token: 'xoxb-1' } },
            memberHeaders,
          ),
        )
      ).status,
    ).toBe(403);
    expect(
      (await app.fetch(get(`/api/v1/integrationFamily/${family.id}/credentials`, memberHeaders)))
        .status,
    ).toBe(403);
    expect(
      (
        await app.fetch(
          post(
            `/api/v1/integration/${spaceIntegration.id}/credentials`,
            { name: 'Nope', method: 'apiKey', secret: { token: 'lin_1' } },
            memberHeaders,
          ),
        )
      ).status,
    ).toBe(403);

    // Org owner can list family credentials and create/revoke space & org credentials.
    const familyList = await app.fetch(
      get(`/api/v1/integrationFamily/${family.id}/credentials`, ownerHeaders),
    );
    expect(familyList.status).toBe(200);
    const familyBody = await parseSuccessBody<Array<Record<string, unknown>>>(familyList);
    expect(familyBody.data).toHaveLength(1);
    expect(familyBody.data[0]?.encryptedSecrets).toBeUndefined();

    const createdSpaceCred = await app.fetch(
      post(
        `/api/v1/integration/${spaceIntegration.id}/credentials`,
        { name: 'Space key', method: 'apiKey', secret: { token: 'lin_space' } },
        ownerHeaders,
      ),
    );
    expect(createdSpaceCred.status).toBe(201);
  });

  it('rejects duplicate live refresh tokens, frees them on revoke, and cascades soft-delete cleanly', async () => {
    const { entity: user } = await createUser();
    const { entity: linearA } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'linear',
      name: 'Linear A',
    });
    const { entity: linearB } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'linear',
      name: 'Linear B',
    });
    const headers = await authHeaders(user.id);

    const first = await app.fetch(
      post(
        `/api/v1/integration/${linearA.id}/credentials`,
        {
          name: 'OAuth A',
          method: 'oauth2',
          secret: {
            token: 'access-a',
            oauth: {
              refreshToken: 'shared-refresh',
              clientId: 'lin-id',
              clientSecret: 'lin-secret',
            },
          },
        },
        headers,
      ),
    );
    expect(first.status).toBe(201);
    const firstId = String((await parseSuccessBody<Record<string, unknown>>(first)).data.id);

    // A second live credential claiming the same refresh token is rejected with 409.
    const conflict = await app.fetch(
      post(
        `/api/v1/integration/${linearB.id}/credentials`,
        {
          name: 'OAuth B',
          method: 'oauth2',
          secret: {
            token: 'access-b',
            oauth: {
              refreshToken: 'shared-refresh',
              clientId: 'lin-id',
              clientSecret: 'lin-secret',
            },
          },
        },
        headers,
      ),
    );
    expect(conflict.status).toBe(409);

    // Revoking first credential tombstones it and hard-deletes its CredentialRefreshToken claim.
    const revoked = await app.fetch(post(`/api/v1/credential/${firstId}/revoke`, {}, headers));
    expect(revoked.status).toBe(200);
    expect(await db.credential.findUnique({ where: { id: firstId } })).toBeNull();
    expect(await db.credentialRefreshToken.count({ where: { credentialId: firstId } })).toBe(0);

    // Now linearB can claim the refresh token cleanly.
    const afterRevoke = await app.fetch(
      post(
        `/api/v1/integration/${linearB.id}/credentials`,
        {
          name: 'OAuth B',
          method: 'oauth2',
          secret: {
            token: 'access-b',
            oauth: {
              refreshToken: 'shared-refresh',
              clientId: 'lin-id',
              clientSecret: 'lin-secret',
            },
          },
        },
        headers,
      ),
    );
    expect(afterRevoke.status).toBe(201);
    const secondId = String((await parseSuccessBody<Record<string, unknown>>(afterRevoke)).data.id);

    // Deleting the parent integration tombstones its credential and drops refresh claims; reviving never revives the credential (SKIP_REVIVE).
    await db.integration.update({ where: { id: linearB.id }, data: { deletedAt: new Date() } });
    expect(await db.credential.findUnique({ where: { id: secondId } })).toBeNull();
    expect(await db.credentialRefreshToken.count({ where: { credentialId: secondId } })).toBe(0);
    await revive(db.integration, { id: linearB.id });
    expect(await db.credential.findUnique({ where: { id: secondId } })).toBeNull();
  });

  it('validates secret shape even for custom integrations without a catalog provider', async () => {
    const { entity: user } = await createUser();
    const { entity: custom } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: null,
      name: 'Custom Webhook App',
    });
    const headers = await authHeaders(user.id);

    const badCreate = await app.fetch(
      post(
        `/api/v1/integration/${custom.id}/credentials`,
        { name: 'Bad OAuth', method: 'oauth2', secret: { token: 'missing-oauth-bundle' } },
        headers,
      ),
    );
    expect(badCreate.status).toBe(400);

    const okCreate = await app.fetch(
      post(
        `/api/v1/integration/${custom.id}/credentials`,
        { name: 'Valid Bearer', method: 'bearer', secret: { token: 'custom-token-1' } },
        headers,
      ),
    );
    expect(okCreate.status).toBe(201);
    const credId = String((await parseSuccessBody<Record<string, unknown>>(okCreate)).data.id);

    const badUpdate = await app.fetch(
      patch(
        `/api/v1/credential/${credId}`,
        { secret: { token: 't', oauth: { refreshToken: 'dangling-oauth-on-bearer' } } },
        headers,
      ),
    );
    expect(badUpdate.status).toBe(400);
  });

  it('falls back from an integration to its IntegrationFamily credential when the provider uses family auth', async () => {
    const { entity: user } = await createUser();
    const { entity: family } = await createIntegrationFamily({
      ownerModel: 'User',
      userId: user.id,
      key: 'google',
      name: 'Google',
    });
    const { entity: drive } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider: 'drive',
      integrationFamilyId: family.id,
      name: 'Google Drive',
    });
    const familyCred = await createCredential({
      resource: { resourceModel: 'IntegrationFamily', resourceId: family.id },
      name: 'Google OAuth',
      method: 'oauth2',
      secret: { token: 'fam-token', oauth: { refreshToken: 'fam-refresh' } },
    });

    const resolved = await fetchIntegrationCredential(drive.id);
    expect(resolved?.id).toBe(familyCred.id);
  });
});
