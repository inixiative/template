/**
 * @atlas
 * @kind hook, component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  contactInfo,
  inquiryInfo,
  makeBatchedQueryFn,
  segmentInfo,
  settingInfo,
  webhookSubscriptionInfo,
} from '@template/sdk';
import type { SettingCatalog } from '@template/shared/settings';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { useBatchQueries } from '@template/ui/lib/batch/useBatchQueries';
import {
  MASTER_DATA_GC_TIME,
  MASTER_DATA_QUERIES,
  MASTER_DATA_STALE_TIME,
  type MasterDataKey,
} from '@template/ui/lib/masterData/registry';
import type { SdkFunction } from '@template/ui/lib/sdkTypes';

const masterDataQueries = Object.values(MASTER_DATA_QUERIES);

export const MasterDataPreloader = ({ enabled = true }: { enabled?: boolean }) => {
  useBatchQueries(masterDataQueries, {
    enabled,
    staleTime: MASTER_DATA_STALE_TIME,
    gcTime: MASTER_DATA_GC_TIME,
  });
  return null;
};

const useMasterDataQuery = <TFn extends SdkFunction>(key: MasterDataKey, fn: TFn) => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: MASTER_DATA_QUERIES[key].queryKey,
    queryFn: makeBatchedQueryFn(queryClient, apiQuery(fn)),
    staleTime: MASTER_DATA_STALE_TIME,
    gcTime: MASTER_DATA_GC_TIME,
  });
};

export const useContactInfo = () =>
  useMasterDataQuery('contact', (opts: Parameters<typeof contactInfo>[0]) => contactInfo(opts));

export const useInquiryInfo = () =>
  useMasterDataQuery('inquiry', (opts: Parameters<typeof inquiryInfo>[0]) => inquiryInfo(opts));

export const useSegmentInfo = () =>
  useMasterDataQuery('segment', (opts: Parameters<typeof segmentInfo>[0]) => segmentInfo(opts));

export const useSettingInfo = () =>
  useMasterDataQuery('setting', (opts: Parameters<typeof settingInfo>[0]) => settingInfo(opts));

export const useSettingCatalog = () => {
  const query = useSettingInfo();
  const catalog = query.data?.data?.types as SettingCatalog | undefined;
  return { ...query, catalog };
};

export const useWebhookSubscriptionInfo = () =>
  useMasterDataQuery('webhookSubscription', (opts: Parameters<typeof webhookSubscriptionInfo>[0]) =>
    webhookSubscriptionInfo(opts),
  );
