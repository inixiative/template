/**
 * @atlas
 * @kind config
 * @partOf feature:users
 * @uses none
 */
import type { NavItem } from '@template/ui/components';
import { ownsContextOrganization, tenantContextToPermissionCheckTarget } from '@template/ui/lib';

export const settingsItem: NavItem = {
  label: 'Settings',
  path: '/settings',
  icon: 'lucide:settings',
  access: (permissions, context) =>
    permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
  items: [
    {
      label: 'Profile',
      path: '/profile',
      icon: 'lucide:user',
      access: (permissions, context) =>
        permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
    },
    {
      label: 'Settings',
      path: '/settings',
      icon: 'lucide:sliders-horizontal',
      access: (permissions, context) =>
        permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
    },
    {
      label: 'Tokens',
      path: '/tokens',
      icon: 'lucide:key',
      access: (permissions, context) =>
        permissions.check(...tenantContextToPermissionCheckTarget(context), 'operate'),
    },
    {
      label: 'Webhooks',
      path: '/webhooks',
      icon: 'lucide:webhook',
      access: (permissions, context) =>
        permissions.check(...tenantContextToPermissionCheckTarget(context), 'operate'),
    },
    {
      label: 'Integrations',
      path: '/integrations',
      icon: 'lucide:plug',
      access: (permissions, context) =>
        permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
      items: [
        {
          label: 'Families',
          path: '/families',
          icon: 'lucide:network',
          access: (permissions, context) =>
            permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
          items: [
            {
              label: 'Integration family',
              path: '/:id',
              alias: true,
              access: (permissions, context) =>
                permissions.check(...tenantContextToPermissionCheckTarget(context), 'read'),
            },
          ],
        },
      ],
    },
    {
      label: 'Auth Providers',
      path: '/authProviders',
      icon: 'lucide:shield-check',
      alias: true,
      access: ownsContextOrganization,
    },
    {
      label: 'Update',
      path: '/update',
      icon: 'lucide:refresh-cw',
      access: (permissions, context) =>
        !!context.space &&
        permissions.check(...tenantContextToPermissionCheckTarget(context), 'manage'),
    },
    // Transfer hidden while transferSpace is disabled (tickets/FEAT-040-transfer-space-merge-org-merge-user.md)
  ],
};
