import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type {
  Organization,
  OrganizationUser,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
} from '@template/db/test';
import { spaceRouter } from '#/modules/space';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

describe('GET /api/v1/space/:id/spaceUsers', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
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

    ({ entity: spaceUser } = await createSpaceUser(
      { role: 'admin' },
      { user, organization: org, space, organizationUser: orgUser },
    ));

    const harness = createTestApp({
      mockUser: user,
      mockOrganizationUsers: [orgUser],
      mockSpaceUsers: [spaceUser],
      mount: [(app) => app.route('/api/v1/space', spaceRouter)],
    });
    fetch = harness.fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('returns every space user', async () => {
    const { entity: memberOrgUser, context: memberCtx } = await createOrganizationUser(
      { role: 'member' },
      { organization: org },
    );
    const { entity: memberSpaceUser } = await createSpaceUser(
      { role: 'member' },
      { user: memberCtx.user, organization: org, space, organizationUser: memberOrgUser },
    );

    const response = await fetch(get(`/api/v1/space/${space.id}/spaceUsers`));
    expect(response.status).toBe(200);

    const { data } = await parseSuccessBody<SpaceUser[]>(response);
    expect(data.map(({ id }) => id).sort()).toEqual([spaceUser.id, memberSpaceUser.id].sort());
  });

  it('searches members by their name and email, and an unknown word finds nobody', async () => {
    const { entity: memberOrgUser, context } = await createOrganizationUser(
      { role: 'member' },
      { organization: org },
    );
    const { entity: memberSpaceUser } = await createSpaceUser(
      { role: 'member' },
      { user: context.user, organization: org, space, organizationUser: memberOrgUser },
    );
    const memberIds = async (search: string) => {
      const response = await fetch(
        get(`/api/v1/space/${space.id}/spaceUsers?search=${encodeURIComponent(search)}`),
      );
      expect(response.status).toBe(200);
      const { data } = await parseSuccessBody<SpaceUser[]>(response);
      return data.map(({ id }) => id);
    };

    expect(await memberIds(context.user.email)).toEqual([memberSpaceUser.id]);
    expect(await memberIds('nobodyhasthisname')).toEqual([]);
    expect(await memberIds(memberSpaceUser.id)).toEqual([]);
  });

  it('omits tenantPermissionRules and jwtVersion from each member user', async () => {
    await db.user.update({
      where: { id: user.id },
      data: { tenantPermissionRules: { 'db:Contact': { read: true } } },
    });

    const response = await fetch(get(`/api/v1/space/${space.id}/spaceUsers`));
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<Record<string, unknown>[]>(response);
    expect(data).toHaveLength(1);
    expect(JSON.stringify(data)).not.toMatch(/tenantPermissionRules|jwtVersion/);
  });
});
