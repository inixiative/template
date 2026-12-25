import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import { Operator } from '@inixiative/json-rules';
import { db } from '@template/db';
import type {
  CustomerRelationship,
  Organization,
  OrganizationUser,
  Segment,
  SegmentMember,
  Space,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createCustomerRelationship,
  createOrganizationUser,
  createSegment,
  createSpace,
  createSpaceUser,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { segmentRouter } from '#/modules/segment';
import type { segmentMemberWithCustomerSchema } from '#/modules/segment/schemas/segmentSchemas';
import { spaceRouter } from '#/modules/space';
import { userRouter } from '#/modules/user';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { del, get, parseSuccessBody, post } from '#tests/utils/request';

const acmeEmailDomainRule = {
  field: 'customerUser.email',
  operator: Operator.endsWith,
  value: '@acme.test',
};

const membersOf = (segmentId: string) => ({
  field: 'segmentMembers',
  arrayOperator: 'any',
  condition: { field: 'segment.id', operator: Operator.equals, value: segmentId },
});

type Membership = SegmentMember & { segment: Segment };
type SegmentMemberWithCustomer = z.infer<typeof segmentMemberWithCustomerSchema>;

describe('segment routes', () => {
  let ownerFetch: ReturnType<typeof createTestApp>['fetch'];
  let customerFetch: ReturnType<typeof createTestApp>['fetch'];
  let testDb: ReturnType<typeof createTestApp>['db'];
  let owner: User;
  let orgUser: OrganizationUser;
  let org: Organization;
  let space: Space;
  let customer: User;
  let customerRelationship: CustomerRelationship;
  let outsider: User;
  let outsiderRelationship: CustomerRelationship;

  beforeEach(async () => {
    const { entity: ou, context } = await createOrganizationUser({ role: 'admin' });
    orgUser = ou;
    owner = context.user;
    org = context.organization;
    space = (await createSpace({}, { organization: org })).entity;

    customer = (await createUser({ email: `customer-${nextFactorySequenceNumber()}@acme.test` }))
      .entity;
    outsider = (await createUser({ email: `outsider-${nextFactorySequenceNumber()}@example.test` }))
      .entity;
    customerRelationship = (
      await createCustomerRelationship({
        customerModel: 'User',
        providerModel: 'Space',
        customerUserId: customer.id,
        providerSpaceId: space.id,
      })
    ).entity;
    outsiderRelationship = (
      await createCustomerRelationship({
        customerModel: 'User',
        providerModel: 'Space',
        customerUserId: outsider.id,
        providerSpaceId: space.id,
      })
    ).entity;

    const mount: MountFn[] = [
      (app) => {
        app.route('/api/v1/space', spaceRouter);
        app.route('/api/v1/segment', segmentRouter);
        app.route('/api/v1/me', meRouter);
        app.route('/api/v1/organization', organizationRouter);
        app.route('/api/v1/user', userRouter);
      },
    ];
    const { entity: spaceUser } = await createSpaceUser({ role: 'admin' }, { ...context, space });
    const ownerHarness = createTestApp({
      mockUser: owner,
      mockOrganizationUsers: [orgUser],
      mockSpaceUsers: [spaceUser],
      mount,
    });
    ownerFetch = ownerHarness.fetch;
    testDb = ownerHarness.db;
    customerFetch = createTestApp({ mockUser: customer, mount }).fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(testDb);
  });

  const createAcmeSegment = async (): Promise<Segment> => {
    const response = await ownerFetch(
      post(`/api/v1/space/${space.id}/segments`, {
        name: `acme-${nextFactorySequenceNumber()}`,
        type: 'dynamic',
        conditions: acmeEmailDomainRule,
      }),
    );
    expect(response.status).toBe(201);
    return (await parseSuccessBody<Segment>(response)).data;
  };

  it('the space owner creates a dynamic segment and it is reconciled on commit', async () => {
    const segment = await createAcmeSegment();
    expect(segment.ownerModel).toBe('Space');
    expect(segment.spaceId).toBe(space.id);

    const members = await ownerFetch(get(`/api/v1/segment/${segment.id}/segmentMembers`));
    const { data } = await parseSuccessBody<SegmentMemberWithCustomer[]>(members);
    expect(data.map((member) => member.customerRelationshipId)).toEqual([customerRelationship.id]);
    expect(data[0]!.customerRelationship.customerUser).toBeTruthy();
  });

  it('members are searched by the customer, memberships by the segment', async () => {
    const segment = await createAcmeSegment();
    const segmentIds = async (fetch: typeof ownerFetch, path: string, search: string) => {
      const response = await fetch(get(`${path}?search=${encodeURIComponent(search)}`));
      expect(response.status).toBe(200);
      const { data } = await parseSuccessBody<{ segmentId: string }[]>(response);
      return data.map(({ segmentId }) => segmentId);
    };
    const members = `/api/v1/segment/${segment.id}/segmentMembers`;
    const memberships = '/api/v1/me/segmentMemberships';

    expect(await segmentIds(ownerFetch, members, customer.email)).toEqual([segment.id]);
    expect(await segmentIds(ownerFetch, members, 'nobodyhasthisname')).toEqual([]);
    expect(await segmentIds(customerFetch, memberships, segment.name)).toEqual([segment.id]);
    expect(await segmentIds(customerFetch, memberships, segment.id)).toEqual([]);
  });

  it('the space lists the segments it owns', async () => {
    const segment = await createAcmeSegment();
    const response = await ownerFetch(get(`/api/v1/space/${space.id}/segments`));
    const { data } = await parseSuccessBody<(Segment & { ruleIssues: unknown[] })[]>(response);
    expect(response.status).toBe(200);
    expect(data.map((each) => each.id)).toContain(segment.id);
    expect(data.find((each) => each.id === segment.id)!.ruleIssues).toEqual([]);
  });

  it('the read carries the rows its rule names, so a degraded rule can say which and why', async () => {
    const { entity: target } = await createSegment(
      {
        ownerModel: 'Space',
        name: `target-${nextFactorySequenceNumber()}`,
        conditions: acmeEmailDomainRule,
      },
      { space },
    );
    const { entity: dependent } = await createSegment(
      { ownerModel: 'Space', conditions: membersOf(target.id) },
      { space },
    );
    const read = async () =>
      (
        await parseSuccessBody<{ ruleReferences: Record<string, unknown>[] }>(
          await ownerFetch(get(`/api/v1/segment/${dependent.id}`)),
        )
      ).data.ruleReferences;

    expect(await read()).toEqual([
      {
        targetModel: 'Segment',
        targetId: target.id,
        targetDeletedAt: null,
      },
    ]);

    await db.segment.update({ where: { id: target.id }, data: { deletedAt: new Date() } });
    const [degraded] = await read();
    expect(degraded).toMatchObject({ targetModel: 'Segment', targetId: target.id });
    expect(degraded?.targetDeletedAt).toBeTruthy();
  });

  it('the customer sees the segment they belong to and cannot read the owner view', async () => {
    const segment = await createAcmeSegment();
    const mine = await customerFetch(get('/api/v1/me/segmentMemberships'));
    const { data } = await parseSuccessBody<Membership[]>(mine);
    expect(mine.status).toBe(200);
    expect(data.map((member) => member.segment.id)).toEqual([segment.id]);
    expect(data[0]!.segment).not.toHaveProperty('conditions');
    expect(data[0]!.segment).not.toHaveProperty('ruleIssues');

    const denied = await customerFetch(get(`/api/v1/segment/${segment.id}`));
    expect(denied.status).toBe(403);
  });

  it('the user context reads a user’s own segments and memberships and refuses everyone else', async () => {
    const segment = await createAcmeSegment();
    const memberships = await customerFetch(get(`/api/v1/user/${customer.id}/segmentMemberships`));
    expect(memberships.status).toBe(200);
    const { data } = await parseSuccessBody<Membership[]>(memberships);
    expect(data.map((member) => member.segment.id)).toEqual([segment.id]);

    const owned = await customerFetch(get(`/api/v1/user/${customer.id}/segments`));
    expect(owned.status).toBe(200);
    expect((await parseSuccessBody<Segment[]>(owned)).data).toEqual([]);

    const denied = await ownerFetch(get(`/api/v1/user/${customer.id}/segmentMemberships`));
    expect(denied.status).toBe(403);
  });

  it('the owner hand-picks an audience as a static segment over ids, scoped to their own customers', async () => {
    const elsewhere = (await createSpace({}, { organization: org })).entity;
    const foreign = (
      await createCustomerRelationship({
        customerModel: 'User',
        providerModel: 'Space',
        customerUserId: outsider.id,
        providerSpaceId: elsewhere.id,
      })
    ).entity;
    const response = await ownerFetch(
      post(`/api/v1/space/${space.id}/segments`, {
        name: `picked-${nextFactorySequenceNumber()}`,
        type: 'static',
        conditions: {
          field: 'id',
          operator: Operator.in,
          value: [outsiderRelationship.id, foreign.id],
        },
      }),
    );
    expect(response.status).toBe(201);
    const picked = (await parseSuccessBody<Segment>(response)).data;

    const members = await ownerFetch(get(`/api/v1/segment/${picked.id}/segmentMembers`));
    const { data } = await parseSuccessBody<SegmentMember[]>(members);
    expect(data.map((member) => member.customerRelationshipId)).toEqual([outsiderRelationship.id]);
  });

  it('reach counts the customers a candidate rule would match, without saving anything', async () => {
    const before = await db.segment.count();
    const response = await ownerFetch(
      post(`/api/v1/space/${space.id}/segments/estimateReach`, { conditions: acmeEmailDomainRule }),
    );
    expect(response.status).toBe(200);
    expect((await parseSuccessBody<{ count: number }>(response)).data).toEqual({ count: 1 });
    expect(await db.segment.count()).toBe(before);
  });

  it('reach refuses a rule the save gate would refuse', async () => {
    const response = await ownerFetch(
      post(`/api/v1/space/${space.id}/segments/estimateReach`, {
        conditions: {
          field: 'customerUser.platformRole',
          operator: Operator.equals,
          value: 'superadmin',
        },
      }),
    );
    expect(response.status).toBe(422);
  });

  it('reach refuses a rule naming a segment the owner does not have', async () => {
    const elsewhere = (await createSpace({}, { organization: org })).entity;
    const { entity: foreign } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailDomainRule },
      { space: elsewhere },
    );
    const response = await ownerFetch(
      post(`/api/v1/space/${space.id}/segments/estimateReach`, {
        conditions: membersOf(foreign.id),
      }),
    );
    expect(response.status).toBe(422);
  });

  it('reach is offered wherever a segment can be created: me and organization as provider', async () => {
    const mine = await ownerFetch(
      post('/api/v1/me/segments/estimateReach', { conditions: acmeEmailDomainRule }),
    );
    expect(mine.status).toBe(200);
    expect((await parseSuccessBody<{ count: number }>(mine)).data).toEqual({ count: 0 });

    const orgs = await ownerFetch(
      post(`/api/v1/organization/${org.id}/segments/estimateReach`, {
        conditions: acmeEmailDomainRule,
      }),
    );
    expect(orgs.status).toBe(200);
    expect((await parseSuccessBody<{ count: number }>(orgs)).data).toEqual({ count: 0 });
  });

  it('deleting a segment tells its members: the member-side removal event names the segment', async () => {
    const segment = await createAcmeSegment();
    const response = await ownerFetch(del(`/api/v1/segment/${segment.id}`));
    expect(response.status).toBe(204);

    const deleted = await db.appEvent.findMany({
      where: { name: 'segment.deleted', data: { path: ['segment', 'id'], equals: segment.id } },
    });
    expect(deleted).toHaveLength(1);

    const removed = await db.appEvent.findMany({
      where: {
        name: 'customerRelationship.segmentsRemoved',
        data: { path: ['customerRelationshipId'], equals: customerRelationship.id },
      },
    });
    expect(
      removed.map((event) => (event.data as { segmentIds: string[] }).segmentIds),
    ).toContainEqual([segment.id]);
  });
});
