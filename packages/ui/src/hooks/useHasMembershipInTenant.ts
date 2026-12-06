/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:store
 */
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export const useHasMembershipInTenant = (context: AuthenticatedContext) =>
  useAppStore((state) => {
    if (context.space) return Boolean(state.auth.spaceUsers?.[context.space.id]);
    if (context.organization)
      return Boolean(state.auth.organizationUsers?.[context.organization.id]);
    return false;
  });
