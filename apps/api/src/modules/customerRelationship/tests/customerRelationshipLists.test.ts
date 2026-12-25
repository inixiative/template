import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { BINDABLE_OWNER_MODELS, type BindableOwnerModel, db } from '@template/db';
import type { CustomerRelationship, Organization } from '@template/db/generated/client/client';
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
import type { ModelRow } from '@template/shared/utils/modelRow';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { spaceRouter } from '#/modules/space';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

type Party = ModelRow<BindableOwnerModel>;
type Side = 'customer' | 'provider';
type PartyRow = { name: string; organization?: object };

const lists = [
  { list: 'customers', listedSide: 'customer', readerSide: 'provider' },
  { list: 'providers', listedSide: 'provider', readerSide: 'customer' },
] as const;

const tenantPermissionRules = { 'db:Contact': { read: true } };

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/me', meRouter);
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/space', spaceRouter);
  },
];

const partyColumns = (side: Side, { model, id }: Party) => ({
  [`${side}Model`]: model,
  [`${side}${model}Id`]: id,
});

const createCustomerRelationshipBetween = async (parties: Record<Side, Party>) =>
  (
    await createCustomerRelationship({
      ...partyColumns('customer', parties.customer),
      ...partyColumns('provider', parties.provider),
    })
  ).entity;

const idsOf = (rows: Pick<CustomerRelationship, 'id'>[]) => rows.map(({ id }) => id).sort();

describe('customers and providers of a user, an organization and a space', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let outsiderFetch: ReturnType<typeof createTestApp>['fetch'];
  let readerParties: Record<BindableOwnerModel, Party>;
  let readerPaths: Record<BindableOwnerModel, string>;
  let ada: Party;
  let globexOrganization: Organization;
  let globex: Party;
  let globexShop: Party;

  const fetchRows = async (path: string) => {
    const response = await fetch(get(path));
    expect(response.status).toBe(200);
    return (
      await parseSuccessBody<(CustomerRelationship & Record<string, PartyRow | null>)[]>(response)
    ).data;
  };
  const fetchIds = async (path: string) => idsOf(await fetchRows(path));

  beforeEach(async () => {
    const { entity: organizationUser, context } = await createOrganizationUser({ role: 'member' });
    const { entity: space } = await createSpace({}, { organization: context.organization });
    const { entity: spaceUser } = await createSpaceUser({ role: 'member' }, { ...context, space });
    readerParties = {
      User: { model: 'User', id: context.user.id },
      Organization: { model: 'Organization', id: context.organization.id },
      Space: { model: 'Space', id: space.id },
    };
    readerPaths = {
      User: '/api/v1/me',
      Organization: `/api/v1/organization/${context.organization.id}`,
      Space: `/api/v1/space/${space.id}`,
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
      tenantPermissionRules,
    });
    const { entity: organization } = await createOrganization({
      name: 'Globex Corporation',
      tenantPermissionRules,
    });
    const { entity: shop } = await createSpace(
      { name: 'Globex Shop', tenantPermissionRules },
      { organization },
    );
    ada = { model: 'User', id: user.id };
    globexOrganization = organization;
    globex = { model: 'Organization', id: organization.id };
    globexShop = { model: 'Space', id: shop.id };
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  for (const model of BINDABLE_OWNER_MODELS) {
    for (const { list, listedSide, readerSide } of lists) {
      describe(`${list} of ${model}`, () => {
        const createCustomerRelationshipWith = (listedParty: Party) =>
          createCustomerRelationshipBetween({
            [readerSide]: readerParties[model],
            [listedSide]: listedParty,
          } as Record<Side, Party>);
        const fetchPartyRows = async () =>
          (await fetchRows(`${readerPaths[model]}/${list}`)).flatMap((row) =>
            BINDABLE_OWNER_MODELS.flatMap((partyModel) => row[`${listedSide}${partyModel}`] ?? []),
          );

        it('lists every party model from this side only', async () => {
          const listed = [
            await createCustomerRelationshipWith(ada),
            await createCustomerRelationshipWith(globex),
            await createCustomerRelationshipWith(globexShop),
          ];
          await createCustomerRelationshipBetween({
            [listedSide]: readerParties[model],
            [readerSide]: ada,
          } as Record<Side, Party>);
          await createCustomerRelationshipBetween({ customer: ada, provider: globex });

          expect(await fetchIds(`${readerPaths[model]}/${list}`)).toEqual(idsOf(listed));
          expect((await fetchPartyRows()).map(({ name }) => name).sort()).toEqual([
            'Ada Moreno',
            'Globex Corporation',
            'Globex Shop',
          ]);
        });

        it("leaves out the other party's permission rules", async () => {
          for (const party of [ada, globex, globexShop])
            await createCustomerRelationshipWith(party);

          const parties = await fetchPartyRows();

          expect(parties).toHaveLength(3);
          expect(parties.some(({ organization }) => organization)).toBe(true);
          expect(JSON.stringify(parties)).not.toContain('tenantPermissionRules');
        });

        it('searches names and emails, not ids', async () => {
          const path = `${readerPaths[model]}/${list}`;
          const adaRow = await createCustomerRelationshipWith(ada);
          const globexRow = await createCustomerRelationshipWith(globex);
          const globexShopRow = await createCustomerRelationshipWith(globexShop);

          expect(await fetchIds(`${path}?search=ada`)).toEqual([adaRow.id]);
          expect(await fetchIds(`${path}?search=moreno.test`)).toEqual([adaRow.id]);
          expect(await fetchIds(`${path}?search=globex`)).toEqual(
            idsOf([globexRow, globexShopRow]),
          );
          expect(await fetchIds(`${path}?search=${globexRow.id}`)).toEqual([]);
        });

        it("finds a space by its organization's name", async () => {
          const { entity: storefront } = await createSpace(
            { name: 'Storefront' },
            { organization: globexOrganization },
          );
          const storefrontRow = await createCustomerRelationshipWith({
            model: 'Space',
            id: storefront.id,
          });

          expect(await fetchIds(`${readerPaths[model]}/${list}?search=globex store`)).toEqual([
            storefrontRow.id,
          ]);
        });

        it('filters by party model and by party name', async () => {
          const path = `${readerPaths[model]}/${list}`;
          await createCustomerRelationshipWith(ada);
          const globexRow = await createCustomerRelationshipWith(globex);

          expect(await fetchIds(`${path}?searchFields[${listedSide}Model]=Organization`)).toEqual([
            globexRow.id,
          ]);
          expect(
            await fetchIds(
              `${path}?searchFields[${listedSide}Organization][name]=Globex Corporation`,
            ),
          ).toEqual([globexRow.id]);
        });

        it('refuses a search by a user field the response leaves out', async () => {
          const response = await fetch(
            get(`${readerPaths[model]}/${list}?searchFields[${listedSide}User][jwtVersion]=1`),
          );
          expect(response.status).toBe(400);
        });

        if (model !== 'User')
          it('refuses someone who is not in it', async () => {
            const response = await outsiderFetch(get(`${readerPaths[model]}/${list}`));
            expect(response.status).toBe(403);
          });
      });
    }
  }
});
