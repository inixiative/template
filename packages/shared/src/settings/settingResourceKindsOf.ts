/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import type { IntegrationFamilyKey, Provider } from '@template/db/generated/client/enums';
import type { SettingResourceModelName } from '@template/shared/settings/resourceModels';
import type { SettingResourceKinds } from '@template/shared/settings/types';

export type SettingResourceKindColumns = {
  provider?: Provider | null;
  key?: IntegrationFamilyKey | null;
};

export const settingResourceKindsOf = (
  resourceModel: SettingResourceModelName,
  { provider, key }: SettingResourceKindColumns = {},
): SettingResourceKinds => {
  if (resourceModel === 'Integration' || resourceModel === 'ProjectIntegration')
    return { provider };
  if (resourceModel === 'IntegrationFamily') return { key };
  return {};
};
