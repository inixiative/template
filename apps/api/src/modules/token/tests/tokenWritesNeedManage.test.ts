import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { Organization, Role, Token } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createToken,
  createUser,
} from '@template/db/test';
import { tokenRouter } from '#/modules/token';
import { createTestApp } from '#tests/createTestApp';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';
import { del, patch, post } from '#tests/utils/request';

let organization: Organization;
let token: Token;

const mount: NonNullable<Parameters<typeof createTestApp>[0]>['mount'] = [
  (hono) => hono.route('/api/v1/token', tokenRouter),
];

const as = async (role: Role) => {
  const { entity: member, context } = await createOrganizationUser({ role }, { organization });
  return createTestApp({ mockUser: context.user, mockOrganizationUsers: [member], mount });
};

const asOwnerOfAnotherOrganization = async () => {
  const { entity: member, context } = await createOrganizationUser({ role: 'owner' });
  return createTestApp({ mockUser: context.user, mockOrganizationUsers: [member], mount });
};

const readGrant = () =>
  entitlementInputFor('db:Organization', ['db:Organization', organization.id], ['read']);

const addsAndEdits = async (app: Awaited<ReturnType<typeof as>>) => [
  (await app.fetch(post(`/api/v1/token/${token.id}/entitlements`, [readGrant()]))).status,
  (await app.fetch(patch(`/api/v1/token/${token.id}`, { name: 'renamed' }))).status,
];

const rowIds = async () =>
  (await db.entitlement.findMany({ where: { targetModel: 'Token', targetTokenId: token.id } })).map(
    ({ id }) => id,
  );

beforeEach(async () => {
  ({ entity: organization } = await createOrganization());
  ({ entity: token } = await createToken({
    ownerModel: 'Organization',
    organizationId: organization.id,
    role: null,
    entitlements: [
      entitlementInputFor('db:Organization', ['db:Organization', organization.id], ['manage']),
    ],
  }));
});

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe("removing a token's entitlement takes administering the token (Aron, 2026-11-16)", () => {
  for (const role of ['viewer', 'member'] as const)
    it(`a ${role} of the organization, who could mint such a token, does not remove its rows`, async () => {
      const ids = await rowIds();
      const response = await (await as(role)).fetch(
        del(`/api/v1/token/${token.id}/entitlements`, undefined, ids),
      );
      expect(response.status).toBe(403);
      expect(await rowIds()).toEqual(ids);
    });

  it('an admin removes a row it could not have granted', async () => {
    const response = await (await as('admin')).fetch(
      del(`/api/v1/token/${token.id}/entitlements`, undefined, await rowIds()),
    );
    expect(response.status).toBe(204);
    expect(await rowIds()).toEqual([]);
  });
});

describe('adding to or editing a token takes managing it (Aron, 2026-12-18)', () => {
  it("someone from another organization does not read a token's entitlements with an empty list", async () => {
    const response = await (await asOwnerOfAnotherOrganization()).fetch(
      post(`/api/v1/token/${token.id}/entitlements`, []),
    );
    expect(response.status).toBe(403);
  });

  it('someone from another organization does not add to it or edit it', async () => {
    expect(await addsAndEdits(await asOwnerOfAnotherOrganization())).toEqual([403, 403]);
  });

  for (const role of ['viewer', 'member'] as const)
    it(`a ${role} of the organization, who does not manage the token, does not add to it or edit it`, async () => {
      expect(await addsAndEdits(await as(role))).toEqual([403, 403]);
    });

  it('an admin adds to it and edits it, and an empty list is refused as input', async () => {
    const app = await as('admin');
    expect(await addsAndEdits(app)).toEqual([201, 200]);
    expect((await app.fetch(post(`/api/v1/token/${token.id}/entitlements`, []))).status).toBe(422);
  });

  it('a person edits their own personal token', async () => {
    const { entity: user } = await createUser();
    const { entity: personal } = await createToken({
      ownerModel: 'User',
      userId: user.id,
      role: null,
    });
    const app = await createTestApp({ mockUser: user, mount });
    expect(
      (await app.fetch(patch(`/api/v1/token/${personal.id}`, { name: 'renamed' }))).status,
    ).toBe(200);
  });
});
