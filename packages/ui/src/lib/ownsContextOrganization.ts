/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import type { NavItem } from '@template/ui/components/layout/navigationTypes';
import { tenantContextToPermissionCheckTarget } from '@template/ui/lib/tenantContextToPermissionCheckTarget';

export const ownsContextOrganization: NonNullable<NavItem['access']> = (permissions, context) =>
  !!context.organization &&
  permissions.check(
    ...tenantContextToPermissionCheckTarget({
      type: 'organization',
      organization: context.organization,
    }),
    'own',
  );
