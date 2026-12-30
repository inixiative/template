/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { InquiryItem, InquiryResolveData } from '@template/sdk';
import {
  meReceivedManyInquiriesQueryKey,
  meSentManyInquiriesQueryKey,
  organizationReceivedManyInquiriesQueryKey,
  organizationSentManyInquiriesQueryKey,
  spaceReceivedManyInquiriesQueryKey,
  spaceSentManyInquiriesQueryKey,
} from '@template/sdk';
import type { ListFilterField } from '@template/ui/lib/listFilterOptions';

export type InquiryType = InquiryItem['type'];
export type InquiryStatus = InquiryItem['status'];
export type InquiryResolutionStatus = InquiryResolveData['body']['status'];

export const INQUIRY_TYPE_LABELS: Record<InquiryType, string> = {
  inviteOrganizationUser: 'Organization Invitation',
  createSpace: 'Space Request',
  updateSpace: 'Space Update',
  transferSpace: 'Space Transfer',
  transferArtifact: 'Artifact Transfer',
  changeEntitlements: 'Permission Request',
};

export const INQUIRY_TERMINAL_STATUSES: InquiryStatus[] = ['approved', 'denied', 'canceled'];

export const isInquiryClosedOrExpired = (inq: {
  status: InquiryStatus;
  expiresAt?: string | null;
}): boolean => {
  if (INQUIRY_TERMINAL_STATUSES.includes(inq.status)) return true;
  if (inq.expiresAt && new Date(inq.expiresAt) < new Date()) return true;
  return false;
};

export type InquiryFilters = {
  types?: InquiryType[];
  statuses?: InquiryStatus[];
  includeExpired?: boolean;
};

export type InquirySearchFields = {
  type?: { in: InquiryType[] };
  status?: { in: InquiryStatus[] };
  expiresAt?: { gte: string };
  targetModel?: { in: ['admin'] };
};

export const inquiryFilterFields = (filters?: InquiryFilters): ListFilterField[] => [
  ...(filters?.types?.length
    ? []
    : [
        {
          field: 'type',
          label: 'Filter by type',
          allLabel: 'All types',
          labels: INQUIRY_TYPE_LABELS,
        },
      ]),
  ...(filters?.statuses?.length
    ? []
    : [{ field: 'status', label: 'Filter by status', allLabel: 'All statuses' }]),
];

export const inquiryFiltersToSearchFields = (
  filters: InquiryFilters,
  now?: Date,
): InquirySearchFields => {
  const searchFields: InquirySearchFields = {};
  if (filters.types?.length) searchFields.type = { in: filters.types };
  if (filters.statuses?.length) searchFields.status = { in: filters.statuses };
  if (filters.includeExpired === false) {
    searchFields.expiresAt = { gte: (now ?? new Date()).toISOString() };
  }
  return searchFields;
};

export type InquiryMeta = {
  id: string;
  updatedAt: string;
  type: InquiryType;
  sourceOrganizationId: string | null;
  sourceSpaceId: string | null;
  targetOrganizationId: string | null;
  targetSpaceId?: string | null;
  targetUserId?: string | null;
};

const sourceSentInquiriesQueryKey = (inq: InquiryMeta): QueryKey => {
  if (inq.sourceSpaceId) return spaceSentManyInquiriesQueryKey({ path: { id: inq.sourceSpaceId } });
  if (inq.sourceOrganizationId)
    return organizationSentManyInquiriesQueryKey({ path: { id: inq.sourceOrganizationId } });
  return meSentManyInquiriesQueryKey();
};

const targetReceivedInquiriesQueryKey = (inq: InquiryMeta): QueryKey => {
  if (inq.targetUserId) return meReceivedManyInquiriesQueryKey();
  if (inq.targetSpaceId)
    return spaceReceivedManyInquiriesQueryKey({ path: { id: inq.targetSpaceId } });
  if (inq.targetOrganizationId)
    return organizationReceivedManyInquiriesQueryKey({ path: { id: inq.targetOrganizationId } });
  return meReceivedManyInquiriesQueryKey();
};

// Query keys affected when the SOURCE side mutates (cancel/delete)
export const queryKeysToInvalidateWhenSourceMutates: Record<
  InquiryType,
  (inq: InquiryMeta) => QueryKey[]
> = {
  inviteOrganizationUser: (inq) => [
    organizationSentManyInquiriesQueryKey({ path: { id: inq.sourceOrganizationId! } }),
  ],
  createSpace: (inq) => [
    organizationSentManyInquiriesQueryKey({ path: { id: inq.sourceOrganizationId! } }),
  ],
  updateSpace: (inq) => [spaceSentManyInquiriesQueryKey({ path: { id: inq.sourceSpaceId! } })],
  transferSpace: (inq) => [spaceSentManyInquiriesQueryKey({ path: { id: inq.sourceSpaceId! } })],
  transferArtifact: (inq) => [sourceSentInquiriesQueryKey(inq)],
  changeEntitlements: (_inq) => [meSentManyInquiriesQueryKey()],
};

// Query keys affected when the TARGET side mutates (resolve/approve/deny)
export const queryKeysToInvalidateWhenTargetMutates: Record<
  InquiryType,
  (inq: InquiryMeta) => QueryKey[]
> = {
  inviteOrganizationUser: (_inq) => [meReceivedManyInquiriesQueryKey()],
  createSpace: (_inq) => [],
  updateSpace: (_inq) => [],
  transferSpace: (inq) => [
    organizationReceivedManyInquiriesQueryKey({ path: { id: inq.targetOrganizationId! } }),
  ],
  transferArtifact: (inq) => [targetReceivedInquiriesQueryKey(inq)],
  changeEntitlements: (inq) => [targetReceivedInquiriesQueryKey(inq)],
};
