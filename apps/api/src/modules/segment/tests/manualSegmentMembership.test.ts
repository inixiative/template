import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import { DbAction, db, HookTiming, registerDbHook, revive, unregisterDbHook } from '@template/db';
import type {
  CustomerRelationship,
  Segment,
  SegmentMember,
  Space,
  User,
} from '@template/db/generated/client/client';
import { ManualSegmentMembership, SegmentType } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createCustomerRelationship,
  createOrganization,
  createOrganizationUser,
  createSegment,
  createSegmentMember,
  createSpace,
  createSpaceUser,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { emitAppEvent } from '#/appEvents/emit';
import { enqueueJob } from '#/jobs/enqueue';
import { meRouter } from '#/modules/me';
import { segmentRouter } from '#/modules/segment';
import { applyMembershipDiff } from '#/modules/segment/services/applyMembershipDiff';
import { reconcileCustomerRelationships } from '#/modules/segment/services/reconcileCustomerRelationships';
import { updateManualSegmentMemberships } from '#/modules/segment/services/updateManualSegmentMemberships';
import {
  acmeEmailDomainRule,
  membersOf,
  segmentMemberCustomerRelationshipIds,
} from '#/modules/segment/tests/fixtures';
import { validateSegmentConditions } from '#/modules/segment/validations/validateSegmentConditions';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody, patch } from '#tests/utils/request';

const { included, excluded } = ManualSegmentMembership;
const matchesNobodyRule = { any: [] };

describe('segment memberships set by hand (Aron, 2026-12-24)', () => {
  let ownerFetch: ReturnType<typeof createTestApp>['fetch'];
  let customerFetch: ReturnType<typeof createTestApp>['fetch'];
  let space: Space;
  let elsewhere: Space;
  let acme: User;
  let matching: CustomerRelationship;
  let notMatching: CustomerRelationship;

  const customerOf = async (user: User, provider: Space = space): Promise<CustomerRelationship> =>
    (
      await createCustomerRelationship({
        customerModel: 'User',
        providerModel: 'Space',
        customerUserId: user.id,
        providerSpaceId: provider.id,
      })
    ).entity;

  const saveSegment = async (conditions: object, type: SegmentType = SegmentType.dynamic) => {
    const { entity: segment } = await createSegment(
      { ownerModel: 'Space', type, conditions },
      { space },
    );
    await emitAppEvent('segment.created', { segment });
    return segment;
  };

  const setByHand = (
    segment: Segment,
    manualMembership: ManualSegmentMembership | null,
    ...customerRelationships: CustomerRelationship[]
  ) =>
    ownerFetch(
      patch(
        `/api/v1/segment/${segment.id}/segmentMembers`,
        customerRelationships.map(({ id }) => ({ customerRelationshipId: id, manualMembership })),
      ),
    );

  const reconcileOnBothRails = async (segment: Segment): Promise<void> => {
    await enqueueJob('reconcileSegment', { segmentId: segment.id });
    await enqueueJob('reconcileCustomerRelationshipSegments', {
      customers: [matching, notMatching].map((customerRelationship) => ({
        customerModel: 'User' as const,
        customerId: customerRelationship.customerUserId!,
      })),
    });
  };

  beforeEach(async () => {
    const { entity: organizationUser, context } = await createOrganizationUser({ role: 'admin' });
    space = (await createSpace({}, { organization: context.organization })).entity;
    elsewhere = (await createSpace({}, { organization: context.organization })).entity;
    acme = (await createUser({ email: `acme-${nextFactorySequenceNumber()}@acme.test` })).entity;
    matching = await customerOf(acme);
    notMatching = await customerOf(
      (await createUser({ email: `other-${nextFactorySequenceNumber()}@example.test` })).entity,
    );
    const { entity: spaceUser } = await createSpaceUser({ role: 'admin' }, { ...context, space });
    const mount: MountFn[] = [
      (app) => {
        app.route('/api/v1/segment', segmentRouter);
        app.route('/api/v1/me', meRouter);
      },
    ];
    ownerFetch = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [organizationUser],
      mockSpaceUsers: [spaceUser],
      mount,
    }).fetch;
    customerFetch = createTestApp({ mockUser: acme, mount }).fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('an included customer stays on both rails when the rule does not match them', async () => {
    const segment = await saveSegment(acmeEmailDomainRule);

    const response = await setByHand(segment, included, notMatching);
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<SegmentMember[]>(response);
    expect(data).toMatchObject([
      { customerRelationshipId: notMatching.id, manualMembership: included, deletedAt: null },
    ]);

    await reconcileOnBothRails(segment);
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual(
      [matching.id, notMatching.id].sort(),
    );
  });

  it('an excluded customer stays out on both rails when the rule matches them', async () => {
    const segment = await saveSegment(acmeEmailDomainRule);
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([matching.id]);

    expect((await setByHand(segment, excluded, matching)).status).toBe(200);
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([]);

    await reconcileOnBothRails(segment);
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([]);
  });

  it('a customer can be excluded before the rule ever matches them', async () => {
    const segment = await saveSegment(matchesNobodyRule);
    await setByHand(segment, excluded, matching);

    const updated = await db.segment.update({
      where: { id: segment.id },
      data: { conditions: acmeEmailDomainRule },
    });
    await emitAppEvent('segment.updated', { segment: updated, previous: segment });

    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([]);
  });

  it('handing a customer back lets the rule decide at once, in a static segment too', async () => {
    for (const type of [SegmentType.dynamic, SegmentType.static]) {
      const segment = await saveSegment(acmeEmailDomainRule, type);
      await setByHand(segment, included, notMatching);
      await setByHand(segment, excluded, matching);
      expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([notMatching.id]);

      expect((await setByHand(segment, null, matching, notMatching)).status).toBe(200);
      expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([matching.id]);
    }
  });

  it('handing back a customer nobody set leaves a static segment as it was computed', async () => {
    const segment = await saveSegment(acmeEmailDomainRule, SegmentType.static);
    await db.user.update({
      where: { id: acme.id },
      data: { email: `moved-${nextFactorySequenceNumber()}@example.test` },
    });

    expect((await setByHand(segment, null, matching, notMatching)).status).toBe(200);
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([matching.id]);
  });

  it('a degraded rule leaves a customer handed back to it where they were', async () => {
    const named = await saveSegment(acmeEmailDomainRule);
    const segment = await saveSegment(membersOf(named.id));
    await setByHand(segment, included, notMatching);
    await db.segment.update({ where: { id: named.id }, data: { deletedAt: new Date() } });

    expect((await setByHand(segment, null, notMatching)).status).toBe(200);
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual(
      [matching.id, notMatching.id].sort(),
    );
  });

  it('a segment built on another follows what was set by hand on it', async () => {
    const base = await saveSegment(acmeEmailDomainRule);
    const derived = await saveSegment(membersOf(base.id));
    expect(await segmentMemberCustomerRelationshipIds(derived.id)).toEqual([matching.id]);

    await setByHand(base, included, notMatching);
    await setByHand(base, excluded, matching);
    expect(await segmentMemberCustomerRelationshipIds(derived.id)).toEqual([notMatching.id]);

    await reconcileOnBothRails(derived);
    expect(await segmentMemberCustomerRelationshipIds(derived.id)).toEqual([notMatching.id]);
  });

  it('restoring a deleted segment brings its members back and leaves the excluded out', async () => {
    const segment = await saveSegment(acmeEmailDomainRule);
    await setByHand(segment, included, notMatching);
    await setByHand(segment, excluded, matching);

    await db.segment.update({ where: { id: segment.id }, data: { deletedAt: new Date() } });
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([]);
    await revive(db.segment, { id: segment.id });

    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([notMatching.id]);
  });

  it('a reconcile already under way does not undo what is set by hand meanwhile', async () => {
    const hookName = 'test:setByHandMeanwhile';
    for (const { manualMembership, customerRelationship, planned } of [
      { manualMembership: excluded, customerRelationship: matching, planned: [matching.id] },
      { manualMembership: included, customerRelationship: notMatching, planned: [] },
    ]) {
      const { entity: segment } = await createSegment(
        { ownerModel: 'Space', conditions: matchesNobodyRule },
        { space },
      );
      if (manualMembership === included)
        await createSegmentMember({}, { segment, customerRelationship });

      let isSet = false;
      registerDbHook(
        hookName,
        'SegmentMember',
        HookTiming.before,
        [DbAction.createManyAndReturn],
        async () => {
          if (isSet) return;
          isSet = true;
          await updateManualSegmentMemberships(segment, [
            { customerRelationshipId: customerRelationship.id, manualMembership },
          ]);
        },
      );
      const diff = await applyMembershipDiff({ segmentId: segment.id, matching: planned }).finally(
        () => unregisterDbHook(hookName),
      );

      expect(isSet).toBe(true);
      expect(diff).toEqual({ added: [], removed: [] });
      expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual(
        manualMembership === included ? [customerRelationship.id] : [],
      );
    }
  });

  it('a customer handed back during their own reconcile stays where the rule puts them', async () => {
    const hookName = 'test:handBackMeanwhile';
    const { entity: base } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailDomainRule },
      { space },
    );
    const segment = await saveSegment({ any: [acmeEmailDomainRule, membersOf(base.id)] });
    await setByHand(segment, included, matching);

    let isHandedBack = false;
    registerDbHook(
      hookName,
      'SegmentMember',
      HookTiming.before,
      [DbAction.createManyAndReturn],
      async () => {
        if (isHandedBack) return;
        isHandedBack = true;
        await updateManualSegmentMemberships(segment, [
          { customerRelationshipId: matching.id, manualMembership: null },
        ]);
      },
    );
    await reconcileCustomerRelationships([matching]).finally(() => unregisterDbHook(hookName));

    expect(isHandedBack).toBe(true);
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([matching.id]);
  });

  it('a rule cannot name a customer by id', () => {
    for (const field of ['id', 'customerUser.id', 'customerOrganization.id', 'customerSpace.id'])
      expect(() =>
        validateSegmentConditions({ field, operator: Operator.in, value: [matching.id] }, 'Space'),
      ).toThrow('Invalid segment conditions');
  });

  it('announces only the customers who moved', async () => {
    const segment = await saveSegment(acmeEmailDomainRule);
    const announced = async (name: string) =>
      (await db.appEvent.findMany({ where: { name }, orderBy: { createdAt: 'asc' } }))
        .map(({ data }) => data as { segmentId: string; customerRelationshipIds: string[] })
        .filter(({ segmentId }) => segmentId === segment.id)
        .map(({ customerRelationshipIds }) => customerRelationshipIds);
    expect(await announced('segment.membersAdded')).toEqual([[matching.id]]);

    await setByHand(segment, included, matching, notMatching);
    expect(await announced('segment.membersAdded')).toEqual([[matching.id], [notMatching.id]]);

    await setByHand(segment, excluded, matching);
    await setByHand(segment, excluded, matching);
    expect(await announced('segment.membersRemoved')).toEqual([[matching.id]]);
  });

  it('the owner lists the excluded apart from the members, without deleted customers', async () => {
    const segment = await saveSegment(acmeEmailDomainRule);
    await setByHand(segment, excluded, matching, notMatching);
    const listed = async (path: string) => {
      const response = await ownerFetch(get(`/api/v1/segment/${segment.id}/segmentMembers${path}`));
      expect(response.status).toBe(200);
      return (await parseSuccessBody<SegmentMember[]>(response)).data
        .map((member) => member.customerRelationshipId)
        .sort();
    };
    expect(await listed('')).toEqual([]);
    expect(await listed('/excluded')).toEqual([matching.id, notMatching.id].sort());
    expect(await listed(`/excluded?search=${encodeURIComponent(acme.email)}`)).toEqual([
      matching.id,
    ]);

    await db.customerRelationship.update({
      where: { id: notMatching.id },
      data: { deletedAt: new Date() },
    });
    expect(await listed('/excluded')).toEqual([matching.id]);
  });

  it('the excluded list hides a deleted customer behind a kept relationship, as the member list does', async () => {
    const { entity: customerOrganization } = await createOrganization();
    const { entity: customerRelationship } = await createCustomerRelationship({
      customerModel: 'Organization',
      providerModel: 'Space',
      customerOrganizationId: customerOrganization.id,
      providerSpaceId: space.id,
    });
    const segment = await saveSegment(matchesNobodyRule);
    await setByHand(segment, excluded, customerRelationship);
    await db.organization.update({
      where: { id: customerOrganization.id },
      data: { deletedAt: new Date() },
    });

    const { data } = await parseSuccessBody<unknown[]>(
      await ownerFetch(get(`/api/v1/segment/${segment.id}/segmentMembers/excluded`)),
    );
    expect(data).toMatchObject([
      {
        customerRelationshipId: customerRelationship.id,
        customerRelationship: { customerOrganization: null },
      },
    ]);
  });

  it('a customer cannot see, search or set that they were included by hand', async () => {
    const segment = await saveSegment(matchesNobodyRule);
    await setByHand(segment, included, matching);

    const response = await customerFetch(get('/api/v1/me/segmentMemberships'));
    const { data } = await parseSuccessBody<SegmentMember[]>(response);
    expect(data.map((member) => member.segmentId)).toEqual([segment.id]);
    expect(data[0]).not.toHaveProperty('manualMembership');

    const searched = await customerFetch(
      get('/api/v1/me/segmentMemberships?searchFields[manualMembership][equals]=included'),
    );
    expect(searched.status).toBe(400);
    const sorted = await customerFetch(
      get('/api/v1/me/segmentMemberships?orderBy=manualMembership:asc'),
    );
    expect(sorted.status).toBe(422);

    const denied = await customerFetch(
      patch(`/api/v1/segment/${segment.id}/segmentMembers`, [
        { customerRelationshipId: matching.id, manualMembership: null },
      ]),
    );
    expect(denied.status).toBe(403);
    expect(
      (await customerFetch(get(`/api/v1/segment/${segment.id}/segmentMembers/excluded`))).status,
    ).toBe(403);
  });

  it('refuses another provider’s customer and one customer named twice, writing nothing', async () => {
    const segment = await saveSegment(matchesNobodyRule);
    const foreign = await customerOf(acme, elsewhere);

    expect((await setByHand(segment, included, matching, foreign)).status).toBe(422);
    expect((await setByHand(segment, included, matching, matching)).status).toBe(422);
    expect(await segmentMemberCustomerRelationshipIds(segment.id)).toEqual([]);
  });
});
