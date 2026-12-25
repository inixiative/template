import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import type { Organization, User } from '@template/db/generated/client/client';
import { TokenOwnerModel } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createToken,
  createUser,
} from '@template/db/test';
import { keyBy } from 'es-toolkit';
import { meRouter } from '#/modules/me';
import type { meReadManyTokensRoute } from '#/modules/me/routes/meReadManyTokens';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

type ReadManyTokensResponse = z.infer<typeof meReadManyTokensRoute.responseSchema>[];

describe('GET /me/tokens', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let org: Organization;

  beforeEach(async () => {
    const { entity: u } = await createUser();
    user = u;

    const { entity: o } = await createOrganization();
    org = o;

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

  it("lists the user's own and membership tokens with their org and space, never the organization's, and no keyHash", async () => {
    const { entity: organizationUser } = await createOrganizationUser(
      { role: 'member' },
      { user, organization: org },
    );
    const { entity: space } = await createSpace({}, { organization: org });
    const { entity: spaceUser } = await createSpaceUser(
      { role: 'member' },
      { user, organization: org, organizationUser, space },
    );
    await createToken({ name: 'User Token', ownerModel: TokenOwnerModel.User }, { user });
    await createToken(
      { name: 'Membership Token', ownerModel: TokenOwnerModel.OrganizationUser },
      { organizationUser, organization: org },
    );
    await createToken(
      { name: 'Space Membership Token', ownerModel: TokenOwnerModel.SpaceUser },
      { spaceUser, space, organization: org },
    );
    await createToken(
      { name: 'Org Token', ownerModel: TokenOwnerModel.Organization },
      { organization: org },
    );

    const response = await fetch(get('/api/v1/me/tokens'));
    const { data } = await parseSuccessBody<ReadManyTokensResponse>(response);

    expect(response.status).toBe(200);
    const byName = keyBy(data, (item) => item.name);
    expect(Object.keys(byName).sort()).toEqual([
      'Membership Token',
      'Space Membership Token',
      'User Token',
    ]);
    expect(byName['Membership Token']).toMatchObject({
      ownerModel: 'OrganizationUser',
      organization: { id: org.id },
      organizationUser: { id: organizationUser.id },
      space: null,
      spaceUser: null,
    });
    expect(byName['Space Membership Token']).toMatchObject({
      ownerModel: 'SpaceUser',
      organization: { id: org.id },
      space: { id: space.id },
      spaceUser: { id: spaceUser.id },
    });
    expect(byName['User Token']).toMatchObject({ organization: null, space: null });
    for (const token of data) {
      expect(token).not.toHaveProperty('keyHash');
      expect(token.keyPrefix).toBeDefined();
    }
  });
});
