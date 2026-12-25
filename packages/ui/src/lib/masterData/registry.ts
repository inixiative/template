/**
 * @atlas
 * @kind registry
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import {
  contactInfo,
  inquiryInfo,
  segmentInfo,
  settingInfo,
  webhookSubscriptionInfo,
} from '@template/sdk';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';

const staticPublicCatalog = {
  meta: { public: true },
  staleTime: Number.POSITIVE_INFINITY,
  gcTime: Number.POSITIVE_INFINITY,
};

export const MASTER_DATA_QUERIES = {
  contact: { ...apiBatchQuery(contactInfo, {}), ...staticPublicCatalog },
  inquiry: { ...apiBatchQuery(inquiryInfo, {}), ...staticPublicCatalog },
  segment: { ...apiBatchQuery(segmentInfo, {}), ...staticPublicCatalog },
  setting: { ...apiBatchQuery(settingInfo, {}), ...staticPublicCatalog },
  webhookSubscription: {
    ...apiBatchQuery(webhookSubscriptionInfo, {}),
    ...staticPublicCatalog,
  },
  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific /api/v1/<model>/info catalogs below
  // ==========================================================================
};
