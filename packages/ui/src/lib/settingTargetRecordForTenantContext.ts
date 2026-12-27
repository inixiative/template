/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import type { SettingResourceModelName } from '@template/shared/settings';
import type { AuthSlice } from '@template/ui/store/types/auth';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const settingTargetRecordForTenantContext = (
  resourceModel: SettingResourceModelName,
  { organization, space }: TenantContext,
  auth: AuthSlice['auth'],
) => {
  switch (resourceModel) {
    case 'User':
      return auth.user;
    case 'Organization':
      return organization;
    case 'OrganizationUser':
      return organization && auth.organizationUsers?.[organization.id];
    case 'Space':
      return space;
    case 'SpaceUser':
      return space && auth.spaceUsers?.[space.id];
    default:
      return undefined;
  }
};
