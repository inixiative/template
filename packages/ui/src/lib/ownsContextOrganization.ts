/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import type { NavItem } from '@template/ui/components/layout/navigationTypes';
import { permissionCheckTargetForTenantContext } from '@template/ui/lib/permissionCheckTargetForTenantContext';

export const ownsContextOrganization: NonNullable<NavItem['access']> = (permissions, context) =>
  !!context.organization &&
  permissions.check(
    ...permissionCheckTargetForTenantContext({
      type: 'organization',
      organization: context.organization,
    }),
    'own',
  );
