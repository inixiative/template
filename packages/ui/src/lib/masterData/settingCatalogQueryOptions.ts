/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { queryOptions } from '@tanstack/react-query';
import type { SettingCatalog } from '@template/shared/settings';
import { MASTER_DATA_QUERIES } from '@template/ui/lib/masterData/registry';

export const settingCatalogQueryOptions = queryOptions({
  ...MASTER_DATA_QUERIES.setting,
  select: ({ data }) => data?.types as SettingCatalog,
});
