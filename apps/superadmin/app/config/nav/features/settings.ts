/**
 * @atlas
 * @kind config
 * @partOf superadmin
 * @uses none
 */
import type { NavItem } from '@template/ui/components';

export const settingsItem: NavItem = {
  label: 'Settings',
  path: '/settings',
  icon: 'lucide:settings',
  items: [
    { label: 'Profile', path: '/profile', icon: 'lucide:user' },
    { label: 'Settings', path: '/settings', icon: 'lucide:sliders-horizontal' },
    { label: 'Tokens', path: '/tokens', icon: 'lucide:key' },
    { label: 'Webhooks', path: '/webhooks', icon: 'lucide:webhook' },
    {
      label: 'Integrations',
      path: '/integrations',
      icon: 'lucide:plug',
      items: [
        {
          label: 'Families',
          path: '/families',
          icon: 'lucide:network',
          items: [{ label: 'Integration family', path: '/:id', alias: true }],
        },
      ],
    },
  ],
};
