import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type {
  Organization,
  OrganizationUser,
  Role,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
} from '@template/db/test';
import { app } from '#/app';
import { createKeyedToken } from '#tests/utils/createKeyedToken';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

type Headers = Record<string, string>;

const bearer = (rawKey: string): Headers => ({ authorization: `Bearer ${rawKey}` });

const remove = async (headers: Headers, path: string) =>
  (await app.request(`/api/v1${path}`, { method: 'DELETE', headers })).status;

describe('removing an organization member, through the route', () => {
  let organization: Organization;
  const member = async (role: Role) => {
    const { entity, context } = await createOrganizationUser({ role }, { organization });
    return { row: entity as OrganizationUser, user: context.user as User };
  };
  const path = (row: OrganizationUser) => `/organizationUser/${row.id}`;

  beforeEach(async () => {
    ({ entity: organization } = await createOrganization());
    await member('owner');
  });

  it("a member's own token cannot leave its member row", async () => {
    const { row } = await member('member');
    const { rawKey } = await createKeyedToken(
      { ownerModel: 'OrganizationUser', role: 'member' },
      { organizationUser: row },
    );
    expect(await remove(bearer(rawKey), path(row))).toBe(403);
  });

  it("an owner's member token removes members through the owner's authority, its own row included", async () => {
    const { row } = await member('owner');
    const { row: memberRow } = await member('member');
    const { rawKey } = await createKeyedToken(
      { ownerModel: 'OrganizationUser', role: 'owner' },
      { organizationUser: row },
    );
    expect(await remove(bearer(rawKey), path(memberRow))).toBe(204);
    expect(await remove(bearer(rawKey), path(row))).toBe(204);
  });

  it("a user's token leaves for its user when it holds manage on the user, not operate: leaving reaches another tenancy (Aron, 2026-10-31)", async () => {
    const { row, user } = await member('member');
    const operator = await createKeyedToken({ ownerModel: 'User', role: 'member' }, { user });
    expect(await remove(bearer(operator.rawKey), path(row))).toBe(403);
    const manager = await createKeyedToken({ ownerModel: 'User', role: 'admin' }, { user });
    expect(await remove(bearer(manager.rawKey), path(row))).toBe(204);
  });
});
