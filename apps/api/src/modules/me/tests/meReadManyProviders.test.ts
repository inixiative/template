import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import type { Organization, Space, User } from '@template/db/generated/client/client';
import type { ProviderModel } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createCustomerRelationship,
  createOrganizationUser,
  createSpace,
  createUser,
} from '@template/db/test';
import { meRouter } from '#/modules/me';
import type { meReadManyProvidersRoute } from '#/modules/me/routes/meReadManyProviders';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

type ReadManyProvidersResponse = z.infer<typeof meReadManyProvidersRoute.responseSchema>[];

describe('GET /me/providers', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let org: Organization;
  let space: Space;

  beforeEach(async () => {
    const { entity: u } = await createUser();
    user = u;

    const { context } = await createOrganizationUser({}, { user });
    org = context.organization;

    const { entity: s } = await createSpace({}, { organization: org });
    space = s;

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

  it('returns empty array when user has no providers', async () => {
    const response = await fetch(get('/api/v1/me/providers'));
    const { data, pagination } = await parseSuccessBody<ReadManyProvidersResponse>(response);

    expect(response.status).toBe(200);
    expect(data).toEqual([]);
    expect(pagination!.total).toBe(0);
  });

  it('returns providers where user is customer', async () => {
    await createCustomerRelationship({
      customerModel: 'User',
      providerModel: 'Space',
      customerUserId: user.id,
      providerSpaceId: space.id,
    });

    const response = await fetch(get('/api/v1/me/providers'));
    const { data } = await parseSuccessBody<ReadManyProvidersResponse>(response);

    expect(response.status).toBe(200);
    expect(data.length).toBeGreaterThanOrEqual(1);
    expect(data.some((p) => p.providerSpaceId === space.id)).toBe(true);
  });

  it('filters by provider model, by provider space, and by the organization of the provider space', async () => {
    const asCustomerOf = async (provider: Organization | Space, providerModel: ProviderModel) =>
      (
        await createCustomerRelationship({
          customerModel: 'User',
          customerUserId: user.id,
          providerModel,
          [`provider${providerModel}Id`]: provider.id,
        })
      ).entity.id;
    const { entity: otherSpace } = await createSpace();
    const ofSpace = await asCustomerOf(space, 'Space');
    const ofOtherSpace = await asCustomerOf(otherSpace, 'Space');
    await asCustomerOf(org, 'Organization');
    const idsMatching = async (query: string) => {
      const response = await fetch(get(`/api/v1/me/providers?${query}`));
      const { data } = await parseSuccessBody<ReadManyProvidersResponse>(response);
      return data.map(({ id }) => id).sort();
    };

    expect(await idsMatching('providerModel=Space')).toEqual([ofSpace, ofOtherSpace].sort());
    expect(await idsMatching(`providerSpaceId=${space.id}`)).toEqual([ofSpace]);
    expect(await idsMatching(`providerOrganizationId=${org.id}`)).toEqual([ofSpace]);
  });

  it('excludes providers for other users', async () => {
    const { entity: otherUser } = await createUser();
    const { context: otherContext } = await createOrganizationUser({}, { user: otherUser });
    const { entity: otherSpace } = await createSpace(
      {},
      { organization: otherContext.organization },
    );
    await createCustomerRelationship({
      customerModel: 'User',
      providerModel: 'Space',
      customerUserId: otherUser.id,
      providerSpaceId: otherSpace.id,
    });

    const response = await fetch(get('/api/v1/me/providers'));
    const { data } = await parseSuccessBody<ReadManyProvidersResponse>(response);

    expect(response.status).toBe(200);
    expect(data).toEqual([]);
  });
});
