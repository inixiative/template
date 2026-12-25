import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { CustomerRelationship } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createCustomerRelationship,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { spaceRouter } from '#/modules/space';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

type Party = { model: 'User' | 'Organization' | 'Space'; id: string };
type Side = 'customer' | 'provider';

const sides = [
  { list: 'customers', listed: 'customer', reader: 'provider' },
  { list: 'providers', listed: 'provider', reader: 'customer' },
] as const;

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/me', meRouter);
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/space', spaceRouter);
  },
];

const onSide = (side: Side, { model, id }: Party) => ({
  [`${side}Model`]: model,
  [`${side}${model}Id`]: id,
});

const relate = async (reader: Side, readerParty: Party, listed: Side, listedParty: Party) =>
  (
    await createCustomerRelationship({
      ...onSide(reader, readerParty),
      ...onSide(listed, listedParty),
    })
  ).entity;

describe('customers and providers of a user, an organization and a space', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let outsiderFetch: ReturnType<typeof createTestApp>['fetch'];
  let readers: Record<Party['model'], Party & { path: string }>;
  let ada: Party;
  let globex: Party;
  let globexShop: Party;

  const read = async (path: string) => {
    const response = await fetch(get(path));
    expect(response.status).toBe(200);
    return (await parseSuccessBody<Record<string, unknown>[]>(response)).data;
  };
  const readIds = async (path: string) => (await read(path)).map(({ id }) => id).sort();
  const idsOf = (rows: CustomerRelationship[]) => rows.map(({ id }) => id).sort();

  beforeEach(async () => {
    const { entity: organizationUser, context } = await createOrganizationUser({ role: 'member' });
    const { entity: space } = await createSpace({}, { organization: context.organization });
    const { entity: spaceUser } = await createSpaceUser({ role: 'member' }, { ...context, space });
    readers = {
      User: { model: 'User', id: context.user.id, path: '/api/v1/me' },
      Organization: {
        model: 'Organization',
        id: context.organization.id,
        path: `/api/v1/organization/${context.organization.id}`,
      },
      Space: { model: 'Space', id: space.id, path: `/api/v1/space/${space.id}` },
    };
    fetch = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [organizationUser],
      mockSpaceUsers: [spaceUser],
      mount,
    }).fetch;
    outsiderFetch = createTestApp({ mockUser: (await createUser()).entity, mount }).fetch;

    const { entity: user } = await createUser({
      name: 'Ada Moreno',
      email: `ada-${nextFactorySequenceNumber()}@moreno.test`,
    });
    const { entity: organization } = await createOrganization({ name: 'Globex Corporation' });
    const { entity: shop } = await createSpace({ name: 'Globex Shop' }, { organization });
    ada = { model: 'User', id: user.id };
    globex = { model: 'Organization', id: organization.id };
    globexShop = { model: 'Space', id: shop.id };
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  for (const model of ['User', 'Organization', 'Space'] as const) {
    for (const { list, listed, reader } of sides) {
      describe(`${list} of a ${model}`, () => {
        it('lists every kind, with who they are, and only from this side', async () => {
          const mine = readers[model];
          const rows = [
            await relate(reader, mine, listed, ada),
            await relate(reader, mine, listed, globex),
            await relate(reader, mine, listed, globexShop),
          ];
          await relate(listed, mine, reader, ada);
          await relate(reader, globex, listed, ada);

          const data = await read(`${mine.path}/${list}`);

          expect(data.map(({ id }) => id).sort()).toEqual(idsOf(rows));
          const names = data.flatMap((row) =>
            [`${listed}User`, `${listed}Organization`, `${listed}Space`]
              .map((relation) => row[relation] as { name: string } | null)
              .flatMap((party) => (party ? [party.name] : [])),
          );
          expect(names.sort()).toEqual(['Ada Moreno', 'Globex Corporation', 'Globex Shop']);
        });

        it('searches names and emails, not ids', async () => {
          const mine = readers[model];
          const path = `${mine.path}/${list}`;
          const adaRow = await relate(reader, mine, listed, ada);
          const globexRow = await relate(reader, mine, listed, globex);
          const globexShopRow = await relate(reader, mine, listed, globexShop);

          expect(await readIds(`${path}?search=ada`)).toEqual([adaRow.id]);
          expect(await readIds(`${path}?search=moreno.test`)).toEqual([adaRow.id]);
          expect(await readIds(`${path}?search=globex`)).toEqual(idsOf([globexRow, globexShopRow]));
          expect(await readIds(`${path}?search=${globexRow.id}`)).toEqual([]);
        });

        it('filters by kind and by one party', async () => {
          const mine = readers[model];
          const path = `${mine.path}/${list}`;
          await relate(reader, mine, listed, ada);
          const globexRow = await relate(reader, mine, listed, globex);

          expect(await readIds(`${path}?searchFields[${listed}Model]=Organization`)).toEqual([
            globexRow.id,
          ]);
          expect(
            await readIds(`${path}?searchFields[${listed}OrganizationId]=${globex.id}`),
          ).toEqual([globexRow.id]);
        });

        it('refuses a search by a user field the response leaves out', async () => {
          const response = await fetch(
            get(`${readers[model].path}/${list}?searchFields[${listed}User][jwtVersion]=1`),
          );
          expect(response.status).toBe(400);
        });

        if (model !== 'User')
          it('refuses someone who is not in it', async () => {
            const response = await outsiderFetch(get(`${readers[model].path}/${list}`));
            expect(response.status).toBe(403);
          });
      });
    }
  }
});
