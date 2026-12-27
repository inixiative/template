import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { DbAction, db, HookTiming, registerDbHook, unregisterDbHook } from '@template/db';
import type { Segment, SegmentMember } from '@template/db/generated/client/client';
import { ManualSegmentMembership } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createCustomerRelationship,
  createOrganizationUser,
  createSegment,
  createSpace,
  createUser,
} from '@template/db/test';
import { gate } from '@template/db/test/gate';
import { applyMembershipDiff } from '#/modules/segment/services/applyMembershipDiff';
import { updateManualSegmentMemberships } from '#/modules/segment/services/updateManualSegmentMemberships';
import { segmentMemberCustomerRelationshipIds } from '#/modules/segment/tests/fixtures';
import { waitForBlockedLockOn } from '#tests/utils/waitForBlockedLockOn';

const { included, excluded } = ManualSegmentMembership;

describe('writers of one segment’s members never deadlock', () => {
  let createSegmentMatchingNobody: () => Promise<Segment>;
  let customerRelationshipIds: string[];

  const includeAndExcludeAlternately = (segment: Segment, ids: string[]) =>
    updateManualSegmentMemberships(
      segment,
      ids.map((customerRelationshipId, index) => ({
        customerRelationshipId,
        manualMembership: index % 2 ? excluded : included,
      })),
    );

  beforeEach(async () => {
    const { context } = await createOrganizationUser({ role: 'admin' });
    const { entity: space } = await createSpace({}, { organization: context.organization });
    createSegmentMatchingNobody = async () =>
      (await createSegment({ ownerModel: 'Space', conditions: { any: [] } }, { space })).entity;
    customerRelationshipIds = [];
    for (let index = 0; index < 10; index += 1) {
      const { entity: user } = await createUser();
      const { entity: customerRelationship } = await createCustomerRelationship({
        customerModel: 'User',
        providerModel: 'Space',
        customerUserId: user.id,
        providerSpaceId: space.id,
      });
      customerRelationshipIds.push(customerRelationship.id);
    }
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('two edits naming the same customers in opposite orders, before and after the rows exist', async () => {
    for (let round = 0; round < 20; round += 1) {
      const segment = await createSegmentMatchingNobody();
      if (round % 2)
        await applyMembershipDiff({ segmentId: segment.id, matching: customerRelationshipIds });

      await Promise.all([
        includeAndExcludeAlternately(segment, customerRelationshipIds),
        includeAndExcludeAlternately(segment, customerRelationshipIds.toReversed()),
      ]);
      expect(await segmentMemberCustomerRelationshipIds(segment.id)).toHaveLength(5);
    }
  });

  it('an edit about to lock its rows while a reconcile adds one and removes the other', async () => {
    const segment = await createSegmentMatchingNobody();
    const segmentId = segment.id;
    const [removedByReconcile, addedByReconcile] = customerRelationshipIds as [string, string];
    for (const matching of [
      [removedByReconcile],
      [removedByReconcile, addedByReconcile],
      [removedByReconcile],
    ])
      await applyMembershipDiff({ segmentId, matching });

    const editInserted = gate();
    const reconcileReachedRemovals = gate();
    const editIsWaiting = gate();
    registerDbHook(
      'test:pauseEditBeforeItsLock',
      'SegmentMember',
      HookTiming.after,
      [DbAction.createManyAndReturn],
      async ({ args }) => {
        if (!(args as { data: Partial<SegmentMember>[] }).data[0]?.manualMembership) return;
        editInserted.open();
        await reconcileReachedRemovals.opened;
      },
    );
    registerDbHook(
      'test:pauseReconcileBeforeItsRemovals',
      'SegmentMember',
      HookTiming.before,
      [DbAction.updateManyAndReturn],
      async ({ args }) => {
        if (!(args as { data: Partial<SegmentMember> }).data.deletedAt) return;
        reconcileReachedRemovals.open();
        await editIsWaiting.opened;
      },
    );
    try {
      const edit = includeAndExcludeAlternately(segment, [removedByReconcile, addedByReconcile]);
      await editInserted.opened;
      const reconcile = applyMembershipDiff({
        segmentId,
        matching: [addedByReconcile],
        within: [removedByReconcile, addedByReconcile],
      });
      const settled = Promise.allSettled([edit, reconcile]);
      await waitForBlockedLockOn('SegmentMember').finally(editIsWaiting.open);
      expect((await settled).map(({ status }) => status)).toEqual(['fulfilled', 'fulfilled']);
    } finally {
      unregisterDbHook('test:pauseEditBeforeItsLock');
      unregisterDbHook('test:pauseReconcileBeforeItsRemovals');
    }

    expect(await segmentMemberCustomerRelationshipIds(segmentId)).toEqual([removedByReconcile]);
  });
});
