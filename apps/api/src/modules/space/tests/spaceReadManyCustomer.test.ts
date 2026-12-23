import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type {
  CustomerRelationship,
  Organization,
  OrganizationUser,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createCustomerRelationship,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { spaceRouter } from '#/modules/space';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

describe('GET /api/v1/space/:id/customers', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let testDb: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let org: Organization;
  let orgUser: OrganizationUser;
  let space: Space;
  let spaceUser: SpaceUser;

  beforeEach(async () => {
    const { entity: ou, context } = await createOrganizationUser({ role: 'admin' });
    orgUser = ou;
    user = context.user;
    org = context.organization;

    const { entity: s } = await createSpace({}, { organization: org });
    space = s;

    const { entity: su } = await createSpaceUser({ role: 'admin' }, { ...context, space });
    spaceUser = su;

    const harness = createTestApp({
      mockUser: user,
      mockOrganizationUsers: [orgUser],
      mockSpaceUsers: [spaceUser],
      mount: [(app) => app.route('/api/v1/space', spaceRouter)],
    });
    fetch = harness.fetch;
    testDb = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(testDb);
  });

  it("returns the space's user and organization customers, and no other space's", async () => {
    const { entity: customerUser } = await createUser();
    const { entity: customerOrganization } = await createOrganization();
    await createCustomerRelationship({
      customerModel: 'User',
      customerUserId: customerUser.id,
      providerModel: 'Space',
      providerSpaceId: space.id,
    });
    await createCustomerRelationship({
      customerModel: 'Organization',
      customerOrganizationId: customerOrganization.id,
      providerModel: 'Space',
      providerSpaceId: space.id,
    });
    const { entity: otherSpace } = await createSpace({}, { organization: org });
    await createCustomerRelationship({
      customerModel: 'User',
      customerUserId: customerUser.id,
      providerModel: 'Space',
      providerSpaceId: otherSpace.id,
    });

    const response = await fetch(get(`/api/v1/space/${space.id}/customers`));
    expect(response.status).toBe(200);

    const { data } = await parseSuccessBody<CustomerRelationship[]>(response);
    expect(data).toHaveLength(2);
    expect(data.some((c) => c.customerUserId === customerUser.id)).toBe(true);
    expect(data.some((c) => c.customerOrganizationId === customerOrganization.id)).toBe(true);
  });
});
