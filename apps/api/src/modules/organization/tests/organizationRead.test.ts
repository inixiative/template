import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import { db } from '@template/db';
import type { Organization, OrganizationUser, User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createUser,
} from '@template/db/test';
import { organizationRouter } from '#/modules/organization';
import type { organizationReadRoute } from '#/modules/organization/routes/organizationRead';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

type ReadOrgResponse = z.infer<typeof organizationReadRoute.responseSchema>;

describe('GET /api/v1/organization/:id', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let user: User;
  let org: Organization;
  let orgUser: OrganizationUser;

  beforeEach(async () => {
    const { entity: u } = await createUser();
    user = u;

    const { entity: o } = await createOrganization();
    org = o;

    const { entity: ou } = await createOrganizationUser(
      { role: 'member' },
      { user, organization: org },
    );
    orgUser = ou;

    const harness = createTestApp({
      mockUser: user,
      mockOrganizationUsers: [orgUser],
      mount: [(app) => app.route('/api/v1/organization', organizationRouter)],
    });
    fetch = harness.fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('returns the organization without its tenantPermissionRules', async () => {
    await db.organization.update({
      where: { id: org.id },
      data: { tenantPermissionRules: { 'db:Contact': { read: true } } },
    });

    const response = await fetch(get(`/api/v1/organization/${org.id}`));
    const { data } = await parseSuccessBody<ReadOrgResponse>(response);

    expect(response.status).toBe(200);
    expect(data.id).toBe(org.id);
    expect(data.name).toBe(org.name);
    expect('tenantPermissionRules' in data).toBe(false);
  });

  it('is accessible without being an org member (public)', async () => {
    const { entity: otherUser } = await createUser();

    const otherHarness = createTestApp({
      mockUser: otherUser,
      mockOrganizationUsers: [],
      mount: [(app) => app.route('/api/v1/organization', organizationRouter)],
    });

    const response = await otherHarness.fetch(get(`/api/v1/organization/${org.id}`));
    expect(response.status).toBe(200);
  });

  it('GET /api/v1/organization/:id/users omits tenantPermissionRules and jwtVersion', async () => {
    await db.user.update({
      where: { id: user.id },
      data: { tenantPermissionRules: { 'db:Contact': { read: true } } },
    });

    const response = await fetch(get(`/api/v1/organization/${org.id}/users`));
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<Record<string, unknown>[]>(response);
    expect(data).toHaveLength(1);
    expect(JSON.stringify(data)).not.toMatch(/tenantPermissionRules|jwtVersion/);
  });
});
