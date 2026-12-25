import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import type { User } from '@template/db/generated/client/client';
import { Role } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createUser,
} from '@template/db/test';
import { meRouter } from '#/modules/me';
import type { meReadManyOrganizationsRoute } from '#/modules/me/routes/meReadManyOrganizations';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

type ReadManyOrgsResponse = z.infer<typeof meReadManyOrganizationsRoute.responseSchema>[];

describe('GET /me/organizations', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;

  beforeEach(async () => {
    const { entity } = await createUser();
    user = entity;

    const harness = createTestApp({
      mockUser: user,
      mount: [(app) => app.route('/api/v1/me', meRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('returns every organization of the user, each with their member row', async () => {
    const { entity: org1 } = await createOrganization({ name: 'Org One' });
    const { entity: org2 } = await createOrganization({ name: 'Org Two' });
    await createOrganizationUser({ role: Role.admin }, { user, organization: org1 });
    await createOrganizationUser({ role: Role.member }, { user, organization: org2 });

    const response = await fetch(get('/api/v1/me/organizations'));
    const { data, pagination } = await parseSuccessBody<ReadManyOrgsResponse>(response);

    expect(response.status).toBe(200);
    expect(pagination!.total).toBe(2);
    expect(data.map(({ name, organizationUser }) => [name, organizationUser.role]).sort()).toEqual([
      ['Org One', 'admin'],
      ['Org Two', 'member'],
    ]);
  });

  it('hides a soft-deleted member row from the relation include', async () => {
    const { entity: org } = await createOrganization({ name: 'Stale Membership Org' });
    const { entity: membership } = await createOrganizationUser(
      { role: Role.member },
      { user, organization: org },
    );
    await db.organizationUser.update({
      where: { id: membership.id },
      data: { deletedAt: new Date() },
    });

    const response = await fetch(get('/api/v1/me/organizations'));
    const { data } = await parseSuccessBody<ReadManyOrgsResponse>(response);

    expect(response.status).toBe(200);
    expect(data.find((m) => m.id === org.id)).toBeUndefined();
  });
});
