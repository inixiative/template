import {
  type OrganizationDeletedPayload,
  organizationDeleted,
} from '#/appEvents/handlers/organization/organizationDeleted';
import {
  type OrganizationUpdatedPayload,
  organizationUpdated,
} from '#/appEvents/handlers/organization/organizationUpdated';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type OrganizationAppEventPayloads = {
  'organization.updated': OrganizationUpdatedPayload;
  'organization.deleted': OrganizationDeletedPayload;
};

export const organizationAppEventNames = {
  organizationUpdated: 'organization.updated',
  organizationDeleted: 'organization.deleted',
} as const;

export const organizationAppEventHandlers: Record<
  keyof OrganizationAppEventPayloads,
  AppEventHandlerFn
> = {
  'organization.updated': organizationUpdated,
  'organization.deleted': organizationDeleted,
};
