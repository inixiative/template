import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createArtifact,
  createCustomerRelationship,
  createOrganization,
  createOrganizationUser,
} from '@template/db/test';
import { app } from '#/app';
import { createUserJwt } from '#tests/utils/createUserJwt';
import { parseSuccessBody } from '#tests/utils/request';

type Party = { id: string; admin: User; member: User };

describe('sharing through a customer relationship: either party shares, and it reaches the other', () => {
  let provider: Party;
  let customer: Party;
  let stranger: Party;
  let relationshipId: string;

  const party = async (): Promise<Party> => {
    const { entity: organization } = await createOrganization();
    const seat = async (role: 'admin' | 'member') =>
      (await createOrganizationUser({ role }, { organization })).context.user;
    return { id: organization.id, admin: await seat('admin'), member: await seat('member') };
  };

  const request = async (user: User, method: string, path: string, body?: unknown) =>
    app.request(`/api/v1${path}`, {
      method,
      headers: {
        authorization: (await createUserJwt(user)).authorization,
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

  const folderOf = async ({ id }: Party, name: string) =>
    (
      await createArtifact({
        kind: 'folder',
        name,
        ownerModel: 'Organization',
        organizationId: id,
      })
    ).entity.id;

  const ownFolderOf = async (user: User) =>
    (await createArtifact({ kind: 'folder', ownerModel: 'User', userId: user.id })).entity.id;

  const share = (user: User, artifactId: string, grant: Record<string, string>) =>
    request(user, 'POST', `/artifact/${artifactId}/artifactPermissions`, grant);

  const relationshipGrant = () => ({
    role: 'viewer',
    granteeModel: 'CustomerRelationship',
    granteeCustomerRelationshipId: relationshipId,
  });

  const shareThroughRelationship = async (user: User, artifactId: string) =>
    (await share(user, artifactId, relationshipGrant())).status;

  const sharedWith = async ({ id, admin }: Party) => {
    const response = await request(admin, 'GET', `/organization/${id}/artifactPermissions`);
    const { data } = await parseSuccessBody<{ artifact: { name: string } }[]>(response);
    return data.map(({ artifact }) => artifact.name);
  };

  beforeEach(async () => {
    [provider, customer, stranger] = [await party(), await party(), await party()];
    relationshipId = (
      await createCustomerRelationship({
        providerModel: 'Organization',
        providerOrganizationId: provider.id,
        customerModel: 'Organization',
        customerOrganizationId: customer.id,
      })
    ).entity.id;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('either party shares, and only the other one is shown it', async () => {
    const quote = await folderOf(provider, 'quote');
    const order = await folderOf(customer, 'order');
    expect(await shareThroughRelationship(provider.admin, quote)).toBe(201);
    expect(await shareThroughRelationship(customer.admin, order)).toBe(201);

    expect(await sharedWith(customer)).toEqual(['quote']);
    expect(await sharedWith(provider)).toEqual(['order']);
    expect((await request(customer.member, 'GET', `/artifact/${quote}`)).status).toBe(200);
    expect((await request(provider.member, 'GET', `/artifact/${order}`)).status).toBe(200);
  });

  it('refuses a sharer who is not a party, and a member who does not manage one', async () => {
    expect(await shareThroughRelationship(stranger.admin, await folderOf(stranger, 'spam'))).toBe(
      403,
    );
    expect(
      await shareThroughRelationship(provider.member, await ownFolderOf(provider.member)),
    ).toBe(403);
    expect(await sharedWith(customer)).toEqual([]);
    expect(await shareThroughRelationship(provider.admin, await ownFolderOf(provider.admin))).toBe(
      201,
    );
  });

  it('only someone who manages a party changes a share, while anyone who manages the artifact may remove it', async () => {
    const quote = await folderOf(provider, 'quote');
    const { data } = await parseSuccessBody<{ id: string }>(
      await share(provider.admin, quote, relationshipGrant()),
    );
    const quoteManager = stranger.admin;
    await share(provider.admin, quote, {
      role: 'admin',
      granteeModel: 'User',
      granteeUserId: quoteManager.id,
    });
    const path = `/artifactPermission/${data.id}`;
    expect((await request(quoteManager, 'PATCH', path, { role: 'member' })).status).toBe(403);
    expect((await request(provider.admin, 'PATCH', path, { role: 'member' })).status).toBe(200);
    expect((await request(quoteManager, 'DELETE', path)).status).toBe(204);
  });

  it('ends with the relationship', async () => {
    const quote = await folderOf(provider, 'quote');
    expect(await shareThroughRelationship(provider.admin, quote)).toBe(201);
    expect((await request(customer.member, 'GET', `/artifact/${quote}`)).status).toBe(200);
    await db.customerRelationship.update({
      where: { id: relationshipId },
      data: { deletedAt: new Date() },
    });
    expect(await sharedWith(customer)).toEqual([]);
    expect((await request(customer.member, 'GET', `/artifact/${quote}`)).status).toBe(403);
  });
});
