import { beforeEach, describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import type { User } from '@template/db/generated/client/client';
import { lensFor } from '@template/db/lens';
import { createToken, createUser } from '@template/db/test';
import { paginate } from '#/lib/prisma/paginate';
import { readRoute } from '#/lib/routeTemplates';
import { makeController } from '#/lib/utils/makeController';
import { Modules } from '#/modules/modules';
import { createTestApp } from '#tests/createTestApp';
import { get, parseErrorBody, parseSuccessBody } from '#tests/utils/request';

const route = readRoute({
  model: Modules.user,
  action: 'trigramSearchProbe',
  skipId: true,
  many: true,
  paginate: true,
  public: true,
  filterLens: {
    parent: lensFor('User'),
    root: { picks: ['name', 'image'], relations: { tokens: { picks: ['name', 'role'] } } },
  },
  responseSchema: z.object({ id: z.string() }),
});

describe('paginate — trigram search on a list route', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let alexander: User;
  let brigitte: User;

  beforeEach(async () => {
    ({ entity: alexander } = await createUser({ name: 'Alexander Hamilton' }));
    ({ entity: brigitte } = await createUser({ name: 'Brigitte Macron' }));
    const controller = makeController(route, async (c, respond) => {
      const { data, pagination } = await paginate(c, c.get('db').user, {
        where: { id: { in: [alexander.id, brigitte.id] } },
      });
      return respond.ok(
        data.map(({ id }) => ({ id })),
        { pagination },
      );
    });
    ({ fetch } = createTestApp({ mount: [(app) => app.openapi(route, controller)] }));
  });

  const search = (query: string) => fetch(get(`/trigramSearchProbe?${query}`));
  const foundIds = async (query: string) => {
    const response = await search(query);
    expect(response.status).toBe(200);
    return (await parseSuccessBody<{ id: string }[]>(response)).data.map(({ id }) => id);
  };

  it('finds a misspelled word', async () => {
    expect(await foundIds('searchFields[name][wordSimilar]=Hamiltn')).toEqual([alexander.id]);
  });

  it('finds a misspelled whole value', async () => {
    expect(await foundIds('searchFields[name][similar]=Alexander%20Hamiltn')).toEqual([
      alexander.id,
    ]);
  });

  it('combines it with a nullable list on the same related row', async () => {
    const owner = { ownerModel: 'User' as const };
    await createToken({ ...owner, name: 'deployment', role: null }, { user: alexander });
    // Each of her tokens meets one condition, and neither meets both.
    await createToken({ ...owner, name: 'deployment', role: 'viewer' }, { user: brigitte });
    await createToken({ ...owner, name: 'billing', role: null }, { user: brigitte });
    const token = 'searchFields[tokens][some]';
    expect(
      await foundIds(
        `${token}[name][wordSimilar]=deploymnt&${token}[role][in]=owner&${token}[role][in][:]=null`,
      ),
    ).toEqual([alexander.id]);
  });

  it.each([
    [
      'a trigram operator on a column with no trigram index',
      'searchFields[image][wordSimilar]=Hamiltn',
    ],
    ['a blank term', 'searchFields[name][wordSimilar]=%20'],
    ['a term over 50 characters', `searchFields[name][wordSimilar]=${'a'.repeat(51)}`],
    [
      'a relation operator on a plain field',
      'searchFields[name][wordSimilar]=Hamiltn&searchFields[name][some]=bad',
    ],
  ])('refuses %s', async (_, query) => {
    const response = await search(query);
    expect([400, 422]).toContain(response.status);
    expect(await parseErrorBody(response)).toBeDefined();
  });
  const reserved = '__prw_cap_01a296d3-81f1-71ad-9e20-f3d5bd1b41ad';
  it.each([
    ['as the search term', `searchFields[name][wordSimilar]=${reserved}`],
    [
      'beside a search term',
      `searchFields[name][wordSimilar]=Hamiltn&searchFields[tokens][some][name][equals]=${reserved}`,
    ],
  ])('answers 400 for a value in prisma-raw-where’s reserved format %s', async (_, query) => {
    const response = await search(query);
    expect(response.status).toBe(400);
    expect(await parseErrorBody(response)).toBeDefined();
  });
});
