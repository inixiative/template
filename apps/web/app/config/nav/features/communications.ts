/**
 * @atlas
 * @kind config
 * @partOf feature:inquiry, feature:email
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
    {
      label: 'Emails',
      path: '/emails',
      items: [
        { label: 'Outbox', path: '/outbox' },
        { label: 'Templates', path: '/templates' },
        { label: 'Components', path: '/components' },
      ],
    },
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
