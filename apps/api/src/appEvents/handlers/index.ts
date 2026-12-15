import {
  type CommunicationAppEventPayloads,
  communicationEventHandlers,
  communicationEventNames,
} from '#/appEvents/handlers/communication';
import {
  type ContactAppEventPayloads,
  contactEventHandlers,
  contactEventNames,
} from '#/appEvents/handlers/contact';
import {
  type CustomerRelationshipAppEventPayloads,
  customerRelationshipEventHandlers,
  customerRelationshipEventNames,
} from '#/appEvents/handlers/customerRelationship';
import {
  type InquiryAppEventPayloads,
  inquiryEventHandlers,
  inquiryEventNames,
} from '#/appEvents/handlers/inquiry';
import {
  type OrganizationAppEventPayloads,
  organizationEventHandlers,
  organizationEventNames,
} from '#/appEvents/handlers/organization';
import {
  type RollingCacheAppEventPayloads,
  rollingCacheEventHandlers,
  rollingCacheEventNames,
} from '#/appEvents/handlers/rollingCache';
import {
  type SegmentAppEventPayloads,
  segmentEventHandlers,
  segmentEventNames,
} from '#/appEvents/handlers/segment';
import {
  type SpaceAppEventPayloads,
  spaceEventHandlers,
  spaceEventNames,
} from '#/appEvents/handlers/space';
import {
  type TagAppEventPayloads,
  tagEventHandlers,
  tagEventNames,
} from '#/appEvents/handlers/tag';
import {
  type TagAttachmentAppEventPayloads,
  tagAttachmentEventHandlers,
  tagAttachmentEventNames,
} from '#/appEvents/handlers/tagAttachment';
import {
  type UserAppEventPayloads,
  userEventHandlers,
  userEventNames,
} from '#/appEvents/handlers/user';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type AppEventPayloads = CommunicationAppEventPayloads &
  ContactAppEventPayloads &
  CustomerRelationshipAppEventPayloads &
  InquiryAppEventPayloads &
  OrganizationAppEventPayloads &
  RollingCacheAppEventPayloads &
  SegmentAppEventPayloads &
  SpaceAppEventPayloads &
  TagAppEventPayloads &
  TagAttachmentAppEventPayloads &
  UserAppEventPayloads;

export const AppEventName = {
  ...communicationEventNames,
  ...contactEventNames,
  ...customerRelationshipEventNames,
  ...inquiryEventNames,
  ...organizationEventNames,
  ...rollingCacheEventNames,
  ...segmentEventNames,
  ...spaceEventNames,
  ...tagEventNames,
  ...tagAttachmentEventNames,
  ...userEventNames,
} as const;

export type AppEventName = (typeof AppEventName)[keyof typeof AppEventName];

export const appEventHandlers: Record<AppEventName, AppEventHandlerFn> = {
  ...communicationEventHandlers,
  ...contactEventHandlers,
  ...customerRelationshipEventHandlers,
  ...inquiryEventHandlers,
  ...organizationEventHandlers,
  ...rollingCacheEventHandlers,
  ...segmentEventHandlers,
  ...spaceEventHandlers,
  ...tagEventHandlers,
  ...tagAttachmentEventHandlers,
  ...userEventHandlers,
};
