/**
 * @atlas
 * @kind hook, component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { useQuery } from '@tanstack/react-query';
import type { SettingCatalog } from '@template/shared/settings';
import { usePrefetchBatchQueries } from '@template/ui/lib/batch/usePrefetchBatchQueries';
import {
  MASTER_DATA_GC_TIME,
  MASTER_DATA_QUERIES,
  MASTER_DATA_STALE_TIME,
} from '@template/ui/lib/masterData/registry';

const masterDataQueries = Object.values(MASTER_DATA_QUERIES);
const masterDataFreshness = { staleTime: MASTER_DATA_STALE_TIME, gcTime: MASTER_DATA_GC_TIME };

export const MasterDataPrefetcher = ({ enabled = true }: { enabled?: boolean }) => {
  usePrefetchBatchQueries(masterDataQueries, { enabled, ...masterDataFreshness });
  return null;
};

export const useContactInfo = () =>
  useQuery({ ...MASTER_DATA_QUERIES.contact, ...masterDataFreshness });

export const useInquiryInfo = () =>
  useQuery({ ...MASTER_DATA_QUERIES.inquiry, ...masterDataFreshness });

export const useSegmentInfo = () =>
  useQuery({ ...MASTER_DATA_QUERIES.segment, ...masterDataFreshness });

export const useSettingInfo = () =>
  useQuery({ ...MASTER_DATA_QUERIES.setting, ...masterDataFreshness });

export const useSettingCatalog = () => {
  const query = useSettingInfo();
  const catalog = query.data?.data?.types as SettingCatalog | undefined;
  return { ...query, catalog };
};

export const useWebhookSubscriptionInfo = () =>
  useQuery({ ...MASTER_DATA_QUERIES.webhookSubscription, ...masterDataFreshness });
