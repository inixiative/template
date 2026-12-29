/**
 * @atlas
 * @kind config
 * @partOf feature:segment
 * @uses none
 */
import type { NavItem } from '@template/ui/components';
import { tenantContextToPermissionCheckTarget } from '@template/ui/lib';

export const segmentsItem: NavItem = {
  label: 'Segments',
  path: '/segments',
  icon: 'lucide:layers',
  access: (permissions, context) =>
    permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
  items: [
    { label: 'Owned', path: '/owned' },
    { label: 'Memberships', path: '/memberships' },
  ],
};
