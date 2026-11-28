/**
 * @atlas
 * @kind registry
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import {
  type BatchQuery,
  batchQuery,
  contactInfo,
  contactInfoQueryKey,
  inquiryInfo,
  inquiryInfoQueryKey,
  segmentInfo,
  segmentInfoQueryKey,
  settingInfo,
  settingInfoQueryKey,
  webhookSubscriptionInfo,
  webhookSubscriptionInfoQueryKey,
} from '@template/sdk';

export const MASTER_DATA_STALE_TIME = Number.POSITIVE_INFINITY;
export const MASTER_DATA_GC_TIME = Number.POSITIVE_INFINITY;

export const MASTER_DATA_QUERIES = {
  contact: batchQuery(contactInfo, contactInfoQueryKey, {}),
  inquiry: batchQuery(inquiryInfo, inquiryInfoQueryKey, {}),
  segment: batchQuery(segmentInfo, segmentInfoQueryKey, {}),
  setting: batchQuery(settingInfo, settingInfoQueryKey, {}),
  webhookSubscription: batchQuery(webhookSubscriptionInfo, webhookSubscriptionInfoQueryKey, {}),
  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific /api/v1/<model>/info catalogs below
  // ==========================================================================
} as const satisfies Record<string, BatchQuery>;

export type MasterDataKey = keyof typeof MASTER_DATA_QUERIES;
