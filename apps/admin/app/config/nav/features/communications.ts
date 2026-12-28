/**
 * @atlas
 * @kind config
 * @partOf feature:inquiry
 * @uses none
 */
import type { NavItem } from '@template/ui/components';
import { tenantContextToPermissionCheckTarget } from '@template/ui/lib';

export const communicationsItem: NavItem = {
  label: 'Communications',
  path: '/communications',
  icon: 'lucide:mail',
  access: (permissions, context) =>
    permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
  items: [
    {
      label: 'Inquiries',
      path: '/inquiries',
      items: [
        { label: 'Sent', path: '/sent' },
        { label: 'Received', path: '/received' },
      ],
    },
  ],
};
