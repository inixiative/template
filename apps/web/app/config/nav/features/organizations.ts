/**
 * @atlas
 * @kind config
 * @partOf feature:tenancy
 * @uses none
 */
import type { NavItem } from '@template/ui/components';
import { tenantContextToPermissionCheckTarget } from '@template/ui/lib';

export const organizationsItem: NavItem = {
  label: 'Organizations',
  path: '/organizations',
  icon: 'lucide:building-2',
  access: (permissions, context) =>
    permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
  items: [
    { label: 'My Organizations', path: '/mine' },
    { label: 'Invitations', path: '/invitations' },
  ],
};
