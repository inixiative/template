/**
 * @atlas
 * @kind config
 * @partOf feature:inquiry
 * @uses none
 */
import type { NavItem } from '@template/ui/components';
import { permissionCheckTargetForTenantContext } from '@template/ui/lib';

export const communicationsItem: NavItem = {
  label: 'Communications',
  path: '/communications',
  icon: 'lucide:mail',
  access: (permissions, context) =>
    permissions.check(...permissionCheckTargetForTenantContext(context), 'read'),
  items: [
    { label: 'Email templates', path: '/emailTemplates' },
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
