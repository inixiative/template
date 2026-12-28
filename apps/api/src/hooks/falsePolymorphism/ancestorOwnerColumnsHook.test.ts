import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  buildToken,
  cleanupTouchedTables,
  createIntegration,
  createOrganization,
  createOrganizationUser,
  createToken,
} from '@template/db/test';

describe("an integration's token receives its integration's ancestor owner columns (Aron, 2026-10-25)", () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const memberIntegration = async () => {
    const { entity: member } = await createOrganizationUser({ role: 'owner' });
    const { entity: integration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: member.organizationId,
      userId: member.userId,
    });
    return integration;
  };

  it('the factory and the hook write the same columns, whatever the caller passed', async () => {
    const integration = await memberIntegration();
    const { entity: elsewhere } = await createOrganization();
    const expectedAncestorColumns = {
      integrationId: integration.id,
      organizationId: integration.organizationId,
      userId: integration.userId,
      spaceId: null,
    };

    const { entity: built } = await buildToken(
      { ownerModel: 'Integration', organizationId: elsewhere.id },
      { integration },
    );
    const { entity: created } = await createToken(
      { ownerModel: 'Integration', organizationId: elsewhere.id },
      { integration },
    );

    expect(built).toMatchObject(expectedAncestorColumns);
    expect(created).toMatchObject(expectedAncestorColumns);
    expect(await db.token.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject(
      expectedAncestorColumns,
    );
  });

  it("an organization's integration gives its tokens the organization and no user", async () => {
    const { entity: organization } = await createOrganization();
    const { entity: integration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organization.id,
    });
    const { entity: token } = await createToken({ ownerModel: 'Integration' }, { integration });
    expect(token).toMatchObject({ organizationId: organization.id, userId: null, spaceId: null });
  });
});
