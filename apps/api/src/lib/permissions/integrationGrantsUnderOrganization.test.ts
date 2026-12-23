import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { EntitlementInput } from '@template/db';
import { db } from '@template/db';
import type { Integration, Organization, Role } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createIntegration,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
} from '@template/db/test';
import { organizationUserRouter } from '#/modules/organizationUser';
import { createTestApp } from '#tests/createTestApp';
import { createKeyedToken } from '#tests/utils/createKeyedToken';
import { createTokenProbeApp } from '#tests/utils/createTokenProbeApp';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';
import { patch, post } from '#tests/utils/request';

const { holds } = createTokenProbeApp();

type Kind = 'Organization' | 'Space' | 'OrganizationUser' | 'SpaceUser';
const kinds: Kind[] = ['Organization', 'Space', 'OrganizationUser', 'SpaceUser'];

let organization: Organization;
const integrations = {} as Record<Kind, Integration>;

beforeEach(async () => {
  ({ entity: organization } = await createOrganization());
  const { entity: space } = await createSpace({}, { organization });
  const { entity: member, context } = await createOrganizationUser(
    { role: 'member' },
    { organization },
  );
  const { entity: spaceMember } = await createSpaceUser({ role: 'member' }, { ...context, space });
  const at = { organizationId: organization.id, role: 'viewer' as const };
  integrations.Organization = (
    await createIntegration({ ...at, ownerModel: 'Organization' })
  ).entity;
  integrations.Space = (
    await createIntegration({ ...at, ownerModel: 'Space', spaceId: space.id })
  ).entity;
  integrations.OrganizationUser = (
    await createIntegration({ ...at, ownerModel: 'OrganizationUser', userId: member.userId })
  ).entity;
  integrations.SpaceUser = (
    await createIntegration({
      ...at,
      ownerModel: 'SpaceUser',
      spaceId: space.id,
      userId: spaceMember.userId,
    })
  ).entity;
});

afterEach(async () => {
  await cleanupTouchedTables(db);
});

const memberKey = async (role: Role, entitlements?: EntitlementInput[]) => {
  const { entity: member } = await createOrganizationUser({ role, entitlements }, { organization });
  return (
    await createKeyedToken(
      { ownerModel: 'OrganizationUser', full: true, role: null },
      { organizationUser: member },
    )
  ).rawKey;
};

describe('granted: the where narrows the kinds an entitlement under the organization reaches (R81, R83)', () => {
  const grant = async (role: Role, granted: EntitlementInput, held?: EntitlementInput[]) => {
    const { entity: member, context } = await createOrganizationUser(
      { role, entitlements: held },
      { organization },
    );
    const { entity: target } = await createOrganizationUser({ role: 'viewer' }, { organization });
    const { app } = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [member],
      mount: [(hono) => hono.route('/api/v1/organizationUser', organizationUserRouter)],
    });
    return (await app.fetch(post(`/api/v1/organizationUser/${target.id}/entitlements`, [granted])))
      .status;
  };

  const underOrganization = (where?: EntitlementInput['where']) => ({
    ...entitlementInputFor(
      'db:Integration',
      ['db:Organization', organization.id, 'organization'],
      ['delete'],
    ),
    ...(where ? { where } : {}),
  });
  const theOrganizations = () =>
    underOrganization({ field: 'ownerModel', operator: 'equals', value: 'Organization' });

  it('unfiltered, it reaches all four kinds: the owner grants it, an admin does not', async () => {
    expect(await grant('owner', underOrganization())).toBe(201);
    expect(await grant('admin', underOrganization())).toBe(403);
  });

  it("where ownerModel = Organization: an admin grants deleting the organization's own integrations", async () => {
    expect(await grant('admin', theOrganizations())).toBe(201);
  });

  it('the holder of the unfiltered grant deletes all four kinds', async () => {
    const key = await memberKey('viewer', [underOrganization()]);
    for (const kind of kinds)
      expect(await holds(key, 'integration', integrations[kind].id, 'delete')).toBe(true);
  });

  it("the holder of the filtered grant deletes the organization's own, nothing else", async () => {
    const key = await memberKey('viewer', [theOrganizations()]);
    expect(await holds(key, 'integration', integrations.Organization.id, 'delete')).toBe(true);
    for (const kind of ['Space', 'OrganizationUser', 'SpaceUser'] as const)
      expect(await holds(key, 'integration', integrations[kind].id, 'delete')).toBe(false);
  });

  it("excluding every other kind is not naming the organization's own: the admin is still refused", async () => {
    const excludingOtherKinds = underOrganization({
      all: [
        { field: 'ownerModel', operator: 'exists' },
        {
          field: 'ownerModel',
          operator: 'notIn',
          value: ['Space', 'OrganizationUser', 'SpaceUser'],
        },
      ],
    });
    expect(await grant('owner', excludingOtherKinds)).toBe(201);
    expect(await grant('admin', excludingOtherKinds)).toBe(403);
  });

  it('a grant that excludes a provider reaches neither that provider, nor no provider, nor another organization', async () => {
    const { entity: otherOrganization } = await createOrganization();
    const integrationOf = async (organizationId: string, provider: Integration['provider']) =>
      (
        await createIntegration({
          ownerModel: 'Organization',
          organizationId,
          provider,
          role: 'viewer',
        })
      ).entity.id;
    const key = await memberKey('viewer', [
      underOrganization({
        all: [
          { field: 'provider', operator: 'exists' },
          { field: 'provider', operator: 'notEquals', value: 'slack' },
        ],
      }),
    ]);
    const deletes = async (id: string) => holds(key, 'integration', id, 'delete');
    expect(await deletes(await integrationOf(organization.id, 'linear'))).toBe(true);
    expect(await deletes(await integrationOf(organization.id, 'slack'))).toBe(false);
    expect(await deletes(await integrationOf(organization.id, null))).toBe(false);
    expect(await deletes(await integrationOf(otherOrganization.id, 'linear'))).toBe(false);
  });

  it('an admin entitled to read every kind under the organization grants that onward', async () => {
    const owning = entitlementInputFor(
      'db:Integration',
      ['db:Organization', organization.id, 'organization'],
      ['read'],
    );
    expect(await grant('admin', owning)).toBe(403);
    expect(await grant('admin', owning, [owning])).toBe(201);
  });

  it("an admin entitled to read the organization's own integrations grants that, not every kind", async () => {
    const owning = (where?: EntitlementInput['where']) => ({
      ...entitlementInputFor(
        'db:Integration',
        ['db:Organization', organization.id, 'organization'],
        ['read'],
      ),
      ...(where ? { where } : {}),
    });
    const theOrganizationsOwn = owning({
      field: 'ownerModel',
      operator: 'equals',
      value: 'Organization',
    });
    expect(await grant('admin', theOrganizationsOwn, [theOrganizationsOwn])).toBe(201);
    expect(await grant('admin', owning(), [theOrganizationsOwn])).toBe(403);
  });

  const kindsIn = (...values: Kind[]) =>
    underOrganization({ field: 'ownerModel', operator: 'in', value: values });

  it('where ownerModel in [...]: an admin grants the kinds it holds, not one more (R88)', async () => {
    expect(await grant('admin', kindsIn('Organization'))).toBe(201);
    expect(await grant('admin', kindsIn('Organization', 'OrganizationUser'))).toBe(403);
    expect(await grant('owner', kindsIn('Organization', 'OrganizationUser'))).toBe(201);
  });

  it('every leaf of a root `all` narrows; a nested rule narrows nothing (R88)', async () => {
    const both = underOrganization({
      all: [
        { field: 'ownerModel', operator: 'in', value: ['Organization', 'OrganizationUser'] },
        { field: 'ownerModel', operator: 'in', value: ['Organization', 'Space'] },
      ],
    });
    expect(await grant('admin', both)).toBe(201);
    const nested = underOrganization({
      all: [{ all: [{ field: 'ownerModel', operator: 'equals', value: 'Organization' }] }],
    });
    expect(await grant('admin', nested)).toBe(403);
  });

  it('the holder of an `in` grant deletes the kinds it names, nothing else', async () => {
    const key = await memberKey('viewer', [kindsIn('Organization', 'OrganizationUser')]);
    expect(await holds(key, 'integration', integrations.Organization.id, 'delete')).toBe(true);
    expect(await holds(key, 'integration', integrations.OrganizationUser.id, 'delete')).toBe(true);
    for (const kind of ['Space', 'SpaceUser'] as const)
      expect(await holds(key, 'integration', integrations[kind].id, 'delete')).toBe(false);
  });
});

describe('an entitlement from an entitlement: a copy, or a narrowed copy, of one held entitlement (R103)', () => {
  const grant = async (granted: EntitlementInput, held: EntitlementInput[]) => {
    const { entity: member, context } = await createOrganizationUser(
      { role: 'admin', entitlements: held },
      { organization },
    );
    const { entity: target } = await createOrganizationUser({ role: 'viewer' }, { organization });
    const { app } = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [member],
      mount: [(hono) => hono.route('/api/v1/organizationUser', organizationUserRouter)],
    });
    return (await app.fetch(post(`/api/v1/organizationUser/${target.id}/entitlements`, [granted])))
      .status;
  };
  const staticSegments = (where: EntitlementInput['where']) => ({
    ...entitlementInputFor(
      'db:Segment',
      ['db:Organization', organization.id, 'organization'],
      ['own'],
    ),
    where,
  });
  const isStatic = { field: 'type', operator: 'equals', value: 'static' };

  it('an exact copy and a narrowed copy pass; the same without its where does not', async () => {
    const held = staticSegments(isStatic);
    expect(await grant(held, [held])).toBe(201);
    expect(
      await grant(
        staticSegments({ all: [isStatic, { field: 'name', operator: 'equals', value: 'x' }] }),
        [held],
      ),
    ).toBe(201);
    expect(
      await grant(
        entitlementInputFor(
          'db:Segment',
          ['db:Organization', organization.id, 'organization'],
          ['own'],
        ),
        [held],
      ),
    ).toBe(403);
  });
});
