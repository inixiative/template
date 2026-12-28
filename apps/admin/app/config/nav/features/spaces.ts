/**
 * @atlas
 * @kind config
 * @partOf feature:tenancy
 * @uses none
 */
import type { NavItem } from '@template/ui/components';
import { permissionCheckTargetForTenantContext } from '@template/ui/lib';

export const spacesItem: NavItem = {
  label: 'Spaces',
  path: '/spaces',
  icon: 'lucide:folder-kanban',
  access: (permissions, context) =>
    permissions.check(...permissionCheckTargetForTenantContext(context), 'read'),
  items: [
    { label: 'Applications', path: '/applications' },
    // Incoming Transfers hidden while transferSpace is disabled (tickets/FEAT-040-transfer-space-merge-org-merge-user.md)
  ],
};
