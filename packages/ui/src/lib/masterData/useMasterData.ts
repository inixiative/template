/**
 * @atlas
 * @kind hook, component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { useQuery } from '@tanstack/react-query';
import { usePrefetchBatchQueries } from '@template/ui/lib/batch/usePrefetchBatchQueries';
import { MASTER_DATA_QUERIES } from '@template/ui/lib/masterData/registry';
import { settingCatalogQuery } from '@template/ui/lib/masterData/settingCatalogQuery';

const masterDataQueries = Object.values(MASTER_DATA_QUERIES);

export const MasterDataPrefetcher = () => {
  usePrefetchBatchQueries(masterDataQueries);
  return null;
};

export const useContactInfo = () => useQuery(MASTER_DATA_QUERIES.contact);

export const useInquiryInfo = () => useQuery(MASTER_DATA_QUERIES.inquiry);

export const useSegmentInfo = () => useQuery(MASTER_DATA_QUERIES.segment);

export const useSettingInfo = () => useQuery(MASTER_DATA_QUERIES.setting);

export const useSettingCatalog = () => useQuery(settingCatalogQuery);

export const useWebhookSubscriptionInfo = () => useQuery(MASTER_DATA_QUERIES.webhookSubscription);
