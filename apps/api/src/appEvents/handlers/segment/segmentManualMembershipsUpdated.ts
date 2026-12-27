/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:segment, primitive:jobs
 */
import { db } from '@template/db';
import type { Segment, SegmentMember } from '@template/db/generated/client/client';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import { customerPartyOfRow } from '#/modules/customerRelationship/lib/customerRelationshipParties';
import { enqueueSegmentReconcileForCustomers } from '#/modules/segment/lib/enqueueSegmentReconcileForCustomers';
import type { MembershipDiff } from '#/modules/segment/services/applyMembershipDiff';
import { publishMembershipChanges } from '#/modules/segment/services/publishMembershipChanges';

export type SegmentManualMembershipsUpdatedPayload = {
  segment: Segment;
  segmentMembers: SegmentMember[];
  diff: MembershipDiff;
};

export const segmentManualMembershipsUpdated = makeAppEvent<SegmentManualMembershipsUpdatedPayload>(
  {
    cb: [
      ({ segment, diff }) => publishMembershipChanges([{ segment, diff }]),
      // why: rules of other segments read this one's members
      async ({ diff }) => {
        const customerRelationships = await db.customerRelationship.findMany({
          where: { id: { in: [...diff.added, ...diff.removed] } },
        });
        await enqueueSegmentReconcileForCustomers(
          customerRelationships.map((customerRelationship) =>
            customerPartyOfRow(
              { model: 'CustomerRelationship', axis: 'customerModel' },
              customerRelationship,
            ),
          ),
        );
      },
    ],
  },
);
