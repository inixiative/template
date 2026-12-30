/**
 * @atlas
 * @kind registry
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';

export const MASTER_DATA_QUERIES = {
  contact: apiBatchQuery(sdk.contact.info),
  inquiry: apiBatchQuery(sdk.inquiry.info),
  segment: apiBatchQuery(sdk.segment.info),
  setting: apiBatchQuery(sdk.setting.info),
  webhookSubscription: apiBatchQuery(sdk.webhookSubscription.info),
  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific /api/v1/<model>/info catalogs below
  // ==========================================================================
};
