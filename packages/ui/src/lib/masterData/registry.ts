/**
 * @atlas
 * @kind registry
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';

const staticPublicCatalog = {
  meta: { public: true },
  staleTime: Number.POSITIVE_INFINITY,
  gcTime: Number.POSITIVE_INFINITY,
};

export const MASTER_DATA_QUERIES = {
  contact: { ...apiBatchQuery(sdk.contact.info), ...staticPublicCatalog },
  inquiry: { ...apiBatchQuery(sdk.inquiry.info), ...staticPublicCatalog },
  segment: { ...apiBatchQuery(sdk.segment.info), ...staticPublicCatalog },
  setting: { ...apiBatchQuery(sdk.setting.info), ...staticPublicCatalog },
  webhookSubscription: {
    ...apiBatchQuery(sdk.webhookSubscription.info),
    ...staticPublicCatalog,
  },
  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific /api/v1/<model>/info catalogs below
  // ==========================================================================
};
