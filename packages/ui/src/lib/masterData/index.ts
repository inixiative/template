export {
  MASTER_DATA_GC_TIME,
  MASTER_DATA_QUERIES,
  MASTER_DATA_STALE_TIME,
  type MasterDataKey,
} from './registry';
export {
  MasterDataPreloader,
  useContactInfo,
  useInquiryInfo,
  useSegmentInfo,
  useSettingCatalog,
  useSettingInfo,
  useWebhookSubscriptionInfo,
} from './useMasterData';
