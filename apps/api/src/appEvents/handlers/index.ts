import {
  type BillingAccountAppEventPayloads,
  billingAccountAppEventHandlers,
  billingAccountAppEventNames,
} from '#/appEvents/handlers/billingAccount';
import {
  type CommunicationAppEventPayloads,
  communicationAppEventHandlers,
  communicationAppEventNames,
} from '#/appEvents/handlers/communication';
import {
  type ContactAppEventPayloads,
  contactAppEventHandlers,
  contactAppEventNames,
} from '#/appEvents/handlers/contact';
import {
  type CustomerRelationshipAppEventPayloads,
  customerRelationshipAppEventHandlers,
  customerRelationshipAppEventNames,
} from '#/appEvents/handlers/customerRelationship';
import {
  type InquiryAppEventPayloads,
  inquiryAppEventHandlers,
  inquiryAppEventNames,
} from '#/appEvents/handlers/inquiry';
import {
  type OrganizationAppEventPayloads,
  organizationAppEventHandlers,
  organizationAppEventNames,
} from '#/appEvents/handlers/organization';
import {
  type RollingCacheAppEventPayloads,
  rollingCacheAppEventHandlers,
  rollingCacheAppEventNames,
} from '#/appEvents/handlers/rollingCache';
import {
  type SegmentAppEventPayloads,
  segmentAppEventHandlers,
  segmentAppEventNames,
} from '#/appEvents/handlers/segment';
import {
  type SpaceAppEventPayloads,
  spaceAppEventHandlers,
  spaceAppEventNames,
} from '#/appEvents/handlers/space';
import {
  type TagAppEventPayloads,
  tagAppEventHandlers,
  tagAppEventNames,
} from '#/appEvents/handlers/tag';
import {
  type TagAttachmentAppEventPayloads,
  tagAttachmentAppEventHandlers,
  tagAttachmentAppEventNames,
} from '#/appEvents/handlers/tagAttachment';
import {
  type UserAppEventPayloads,
  userAppEventHandlers,
  userAppEventNames,
} from '#/appEvents/handlers/user';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type AppEventPayloads = BillingAccountAppEventPayloads &
  CommunicationAppEventPayloads &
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

export type AppEventEmission = {
  [K in keyof AppEventPayloads]: { name: K; data: AppEventPayloads[K] & Record<string, unknown> };
}[keyof AppEventPayloads];

export const AppEventName = {
  ...billingAccountAppEventNames,
  ...communicationAppEventNames,
  ...contactAppEventNames,
  ...customerRelationshipAppEventNames,
  ...inquiryAppEventNames,
  ...organizationAppEventNames,
  ...rollingCacheAppEventNames,
  ...segmentAppEventNames,
  ...spaceAppEventNames,
  ...tagAppEventNames,
  ...tagAttachmentAppEventNames,
  ...userAppEventNames,
} as const;

export type AppEventName = (typeof AppEventName)[keyof typeof AppEventName];

export const appEventHandlers: Record<AppEventName, AppEventHandlerFn> = {
  ...billingAccountAppEventHandlers,
  ...communicationAppEventHandlers,
  ...contactAppEventHandlers,
  ...customerRelationshipAppEventHandlers,
  ...inquiryAppEventHandlers,
  ...organizationAppEventHandlers,
  ...rollingCacheAppEventHandlers,
  ...segmentAppEventHandlers,
  ...spaceAppEventHandlers,
  ...tagAppEventHandlers,
  ...tagAttachmentAppEventHandlers,
  ...userAppEventHandlers,
};
