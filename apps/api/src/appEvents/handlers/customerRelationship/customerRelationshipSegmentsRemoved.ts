/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses primitive:websockets
 */
import { customerRelationshipSegmentMembershipRefetchHandoffs } from '#/appEvents/handlers/customerRelationship/customerRelationshipSegmentMembershipRefetchHandoffs';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { CustomerParty } from '#/modules/customerRelationship/lib/customerRelationshipParties';

export type CustomerRelationshipSegmentsRemovedPayload = CustomerParty & {
  customerRelationshipId: string;
  segmentIds: string[];
};

export const customerRelationshipSegmentsRemoved =
  makeAppEvent<CustomerRelationshipSegmentsRemovedPayload>({
    websocket: customerRelationshipSegmentMembershipRefetchHandoffs,
  });
