/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses feature:segment, primitive:jobs, primitive:websockets
 */
import { db } from '@template/db';
import type { Segment, SegmentMember } from '@template/db/generated/client/client';
import { refetchQueryEvent, WS_CHANNELS } from '@template/shared/ws';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import { customerSideOfRow } from '#/modules/customerRelationship/lib/customerRelationshipSides';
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
    websocket: ({ segment }) => [
      {
        kind: 'channels',
        target: { channels: [WS_CHANNELS.segmentReadManySegmentMembers.name(segment.id)] },
        message: {
          data: refetchQueryEvent({
            _id: 'segmentReadManySegmentMembers',
            path: { id: segment.id },
          }),
        },
      },
    ],
    cb: [
      ({ segment, diff }) => publishMembershipChanges([{ segment, diff }]),
      // why: rules of other segments read this one's members
      async ({ diff }) => {
        const moved = await db.customerRelationship.findMany({
          where: { id: { in: [...diff.added, ...diff.removed] } },
        });
        await enqueueSegmentReconcileForCustomers(
          moved.map((customerRelationship) =>
            customerSideOfRow(
              { model: 'CustomerRelationship', axis: 'customerModel' },
              customerRelationship,
            ),
          ),
        );
      },
    ],
  },
);
