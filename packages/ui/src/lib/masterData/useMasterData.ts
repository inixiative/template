/**
 * @atlas
 * @kind hook, component, componentShell
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { useQuery } from '@tanstack/react-query';
import { usePrefetchBatchQueries } from '@template/ui/lib/batch/usePrefetchBatchQueries';
import { MASTER_DATA_QUERIES } from '@template/ui/lib/masterData/registry';
import { settingCatalogQueryOptions } from '@template/ui/lib/masterData/settingCatalogQueryOptions';

const masterDataQueries = Object.values(MASTER_DATA_QUERIES);

export const MasterDataPrefetcher = () => {
  usePrefetchBatchQueries(masterDataQueries);
  return null;
};

export const useContactInfo = () => useQuery(MASTER_DATA_QUERIES.contact);

export const useInquiryInfo = () => useQuery(MASTER_DATA_QUERIES.inquiry);

export const useSegmentInfo = () => useQuery(MASTER_DATA_QUERIES.segment);

export const useSettingCatalog = () => useQuery(settingCatalogQueryOptions);

export const useWebhookSubscriptionInfo = () => useQuery(MASTER_DATA_QUERIES.webhookSubscription);
