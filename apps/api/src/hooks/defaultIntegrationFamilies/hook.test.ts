import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { DEFAULT_INTEGRATION_FAMILIES } from '@template/shared/integrations/defaultIntegrationFamilies';
import '#tests/createTestApp';

const familiesOf = (where: Record<string, unknown>) =>
  db.withDeleted(() => db.integrationFamily.findMany({ where: { key: 'inixiative', ...where } }));

describe('default integration families', () => {
  beforeEach(() => {
    DEFAULT_INTEGRATION_FAMILIES.push('inixiative');
  });

  afterEach(async () => {
    DEFAULT_INTEGRATION_FAMILIES.length = 0;
    await cleanupTouchedTables(db);
  });

  it('gives every new owner, of each of the five owner models, the default families', async () => {
    const { entity: user } = await createUser();
    const { entity: organization } = await createOrganization();
    const { entity: organizationUser } = await createOrganizationUser({
      organizationId: organization.id,
    });
    const { entity: space } = await createSpace({ organizationId: organization.id });
    const { entity: spaceUser } = await createSpaceUser({
      organizationId: organization.id,
      spaceId: space.id,
      userId: organizationUser.userId,
    });

    const [userFamily] = await familiesOf({ ownerModel: 'User', userId: user.id });
    expect(userFamily?.name).toBe('inixiative');
    expect(
      await familiesOf({ ownerModel: 'Organization', organizationId: organization.id }),
    ).toHaveLength(1);
    expect(
      await familiesOf({
        ownerModel: 'OrganizationUser',
        organizationId: organization.id,
        userId: organizationUser.userId,
      }),
    ).toHaveLength(1);
    expect(
      await familiesOf({ ownerModel: 'Space', organizationId: organization.id, spaceId: space.id }),
    ).toHaveLength(1);
    expect(
      await familiesOf({
        ownerModel: 'SpaceUser',
        organizationId: organization.id,
        spaceId: space.id,
        userId: spaceUser.userId,
      }),
    ).toHaveLength(1);
  });

  it("tombstones and revives an owner's default families with the owner", async () => {
    const { entity: organization } = await createOrganization();
    await db.organization.update({
      where: { id: organization.id },
      data: { deletedAt: new Date() },
    });
    const [removed] = await familiesOf({
      ownerModel: 'Organization',
      organizationId: organization.id,
    });
    expect(removed?.deletedAt).not.toBeNull();

    await db.withDeleted(() =>
      db.organization.update({ where: { id: organization.id }, data: { deletedAt: null } }),
    );
    const [revived] = await familiesOf({
      ownerModel: 'Organization',
      organizationId: organization.id,
    });
    expect(revived?.deletedAt).toBeNull();
  });

  it('gives nothing while the registry is empty', async () => {
    DEFAULT_INTEGRATION_FAMILIES.length = 0;
    const { entity: user } = await createUser();
    expect(await familiesOf({ userId: user.id })).toHaveLength(0);
  });
});
