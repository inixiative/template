import {
  type CustomerRelationshipCreatedPayload,
  customerRelationshipCreated,
} from '#/appEvents/handlers/customerRelationship/customerRelationshipCreated';
import {
  type CustomerRelationshipSegmentsAddedPayload,
  customerRelationshipSegmentsAdded,
} from '#/appEvents/handlers/customerRelationship/customerRelationshipSegmentsAdded';
import {
  type CustomerRelationshipSegmentsRemovedPayload,
  customerRelationshipSegmentsRemoved,
} from '#/appEvents/handlers/customerRelationship/customerRelationshipSegmentsRemoved';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type CustomerRelationshipAppEventPayloads = {
  'customerRelationship.created': CustomerRelationshipCreatedPayload;
  'customerRelationship.segmentsAdded': CustomerRelationshipSegmentsAddedPayload;
  'customerRelationship.segmentsRemoved': CustomerRelationshipSegmentsRemovedPayload;
};

export const customerRelationshipAppEventNames = {
  customerRelationshipCreated: 'customerRelationship.created',
  customerRelationshipSegmentsAdded: 'customerRelationship.segmentsAdded',
  customerRelationshipSegmentsRemoved: 'customerRelationship.segmentsRemoved',
} as const;

export const customerRelationshipAppEventHandlers: Record<
  keyof CustomerRelationshipAppEventPayloads,
  AppEventHandlerFn
> = {
  'customerRelationship.created': customerRelationshipCreated,
  'customerRelationship.segmentsAdded': customerRelationshipSegmentsAdded,
  'customerRelationship.segmentsRemoved': customerRelationshipSegmentsRemoved,
};
