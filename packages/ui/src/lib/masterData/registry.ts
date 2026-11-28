/**
 * @atlas
 * @kind registry
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import {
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
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';

export const MASTER_DATA_STALE_TIME = Number.POSITIVE_INFINITY;
export const MASTER_DATA_GC_TIME = Number.POSITIVE_INFINITY;

const publicCatalog = { public: true };

export const MASTER_DATA_QUERIES = {
  contact: { ...apiBatchQuery(contactInfo, contactInfoQueryKey, {}), meta: publicCatalog },
  inquiry: { ...apiBatchQuery(inquiryInfo, inquiryInfoQueryKey, {}), meta: publicCatalog },
  segment: { ...apiBatchQuery(segmentInfo, segmentInfoQueryKey, {}), meta: publicCatalog },
  setting: { ...apiBatchQuery(settingInfo, settingInfoQueryKey, {}), meta: publicCatalog },
  webhookSubscription: {
    ...apiBatchQuery(webhookSubscriptionInfo, webhookSubscriptionInfoQueryKey, {}),
    meta: publicCatalog,
  },
  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific /api/v1/<model>/info catalogs below
  // ==========================================================================
};
