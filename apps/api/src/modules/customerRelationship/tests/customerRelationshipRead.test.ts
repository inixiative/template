import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { Space, User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createCustomerRelationship,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { customerRelationshipRouter } from '#/modules/customerRelationship';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

const tenantPermissionRules = { 'db:Contact': { read: true } };

describe('GET /customerRelationship/:id', () => {
  let path: string;
  let customerUser: User;
  let providerSpace: Space;
  let provider: Parameters<typeof createTestApp>[0];
  let organizationAdmin: Parameters<typeof createTestApp>[0];

  const fetchAs = (options: Parameters<typeof createTestApp>[0], requestPath = path) =>
    createTestApp({
      ...options,
      mount: [(app) => app.route('/api/v1/customerRelationship', customerRelationshipRouter)],
    }).fetch(get(requestPath));

  beforeEach(async () => {
    customerUser = (await createUser({ tenantPermissionRules })).entity;
    const { entity: organizationUser, context } = await createOrganizationUser({ role: 'admin' });
    organizationAdmin = { mockUser: context.user, mockOrganizationUsers: [organizationUser] };
    providerSpace = (
      await createSpace({ tenantPermissionRules }, { organization: context.organization })
    ).entity;
    const { entity: spaceUser } = await createSpaceUser(
      { role: 'member' },
      { ...context, space: providerSpace },
    );
    provider = { ...organizationAdmin, mockSpaceUsers: [spaceUser] };
    const { entity: customerRelationship } = await createCustomerRelationship({
      customerModel: 'User',
      customerUserId: customerUser.id,
      providerModel: 'Space',
      providerSpaceId: providerSpace.id,
    });
    path = `/api/v1/customerRelationship/${customerRelationship.id}`;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('gives the customer and the provider both parties, without their permission rules', async () => {
    for (const reader of [{ mockUser: customerUser }, provider]) {
      const response = await fetchAs(reader);
      expect(response.status).toBe(200);
      const { data } = await parseSuccessBody<Record<string, unknown>>(response);
      expect(data).toMatchObject({
        customerUser: { id: customerUser.id, name: customerUser.name, email: customerUser.email },
        customerOrganization: null,
        customerSpace: null,
        providerUser: null,
        providerOrganization: null,
        providerSpace: {
          id: providerSpace.id,
          organization: { id: providerSpace.organizationId },
        },
      });
      expect(JSON.stringify(data)).not.toMatch(/tenantPermissionRules|jwtVersion/);
    }
  });

  it('refuses whoever can read neither party, an admin above the provider space included', async () => {
    const { entity: outsider } = await createUser();
    for (const reader of [{ mockUser: outsider }, organizationAdmin])
      expect((await fetchAs(reader)).status).toBe(403);
  });

  it('answers 404 for a relationship that does not exist', async () => {
    const response = await fetchAs(
      { mockUser: customerUser },
      '/api/v1/customerRelationship/00000000-0000-7000-8000-0000000000ff',
    );
    expect(response.status).toBe(404);
  });
});
