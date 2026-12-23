import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type {
  Integration,
  Organization,
  OrganizationUser,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createIntegration,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { integrationReadResponseSchema } from '#/modules/integration/schemas/integrationSchemas';
import { spaceRouter } from '#/modules/space';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

describe('GET /api/v1/space/:id/integrations', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let org: Organization;
  let orgUser: OrganizationUser;
  let space: Space;
  let spaceUser: SpaceUser;
  let names: [string, string, string];

  beforeEach(async () => {
    const { entity: ou, context } = await createOrganizationUser({ role: 'member' });
    orgUser = ou;
    user = context.user;
    org = context.organization;
    const { entity: s } = await createSpace({}, { organization: org });
    space = s;
    const { entity: su } = await createSpaceUser({ role: 'viewer' }, { ...context, space });
    spaceUser = su;

    const seq = nextFactorySequenceNumber();
    names = [`Space A ${seq}`, `Space B ${seq}`, `Space C ${seq}`];
    for (const name of names) {
      await createIntegration({
        name,
        provider: 'linear',
        ownerModel: 'Space',
        organizationId: org.id,
        spaceId: space.id,
      });
    }

    const { entity: siblingSpace } = await createSpace({}, { organization: org });
    await createIntegration({
      name: `Sibling space ${seq}`,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: siblingSpace.id,
    });
    await createIntegration({
      name: `Org ${seq}`,
      ownerModel: 'Organization',
      organizationId: org.id,
    });
    await createIntegration({
      name: `Space membership ${seq}`,
      ownerModel: 'SpaceUser',
      organizationId: org.id,
      spaceId: space.id,
      userId: user.id,
    });
    const { entity: removed } = await createIntegration({
      name: `Removed ${seq}`,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });

    const harness = createTestApp({
      mockUser: user,
      mockOrganizationUsers: [orgUser],
      mockSpaceUsers: [spaceUser],
      mount: [(app) => app.route('/api/v1/space', spaceRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
    await db.integration.update({ where: { id: removed.id }, data: { deletedAt: new Date() } });
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it("lists only the space's own integrations, with exactly the read fields, to a member who can read it", async () => {
    const response = await fetch(get(`/api/v1/space/${space.id}/integrations`));
    const { data } = await parseSuccessBody<Integration[]>(response);

    expect(response.status).toBe(200);
    expect(data.map((integration) => integration.name).sort()).toEqual([...names].sort());
    expect(
      data.every(
        (integration) => integration.ownerModel === 'Space' && integration.spaceId === space.id,
      ),
    ).toBe(true);
    const readFields = Object.keys(integrationReadResponseSchema.shape).sort();
    for (const integration of data) expect(Object.keys(integration).sort()).toEqual(readFields);
  });

  it('filters and paginates', async () => {
    await createIntegration({
      name: 'Filtered out',
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });

    const response = await fetch(
      get(
        `/api/v1/space/${space.id}/integrations?searchFields[name]=${encodeURIComponent('Space ')}&page=2&pageSize=2`,
      ),
    );
    const { data, pagination } = await parseSuccessBody<Integration[]>(response);

    expect(response.status).toBe(200);
    expect(data).toHaveLength(1);
    expect(pagination).toMatchObject({ page: 2, total: 3, totalPages: 2 });
  });
});
