/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import type {
  RoutingSearchParams,
  UrlSearchParamUpdates,
} from '@template/ui/hooks/useSyncTenantContextWithUrlAndAuthorizeRoute/types';
import { type SearchInput, toUrlSearchParams } from '@template/ui/lib/searchParams';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { isEmptyObject } from 'es-toolkit';

export const isContextNamedInSearchParams = (
  context: TenantContext,
  { organizationId, spaceId }: RoutingSearchParams,
): boolean => {
  if (context.type === 'space') return context.space?.id === spaceId;
  return context.type === 'organization' && context.organization?.id === organizationId;
};

export type BuildSearchParamUpdatesInput = {
  searchParams: RoutingSearchParams;
  context: TenantContext;
  spoofUserEmail: string | null;
  flowId: string | null;
  isKnownOrganization: (organizationId: string) => boolean;
  isKnownSpace: (spaceId: string) => boolean;
};

export const buildSearchParamUpdates = ({
  searchParams,
  context,
  spoofUserEmail,
  flowId,
  isKnownOrganization,
  isKnownSpace,
}: BuildSearchParamUpdatesInput): UrlSearchParamUpdates | null => {
  const updates: UrlSearchParamUpdates = {};
  if (spoofUserEmail !== searchParams.spoofEmail) updates.spoof = spoofUserEmail;
  if (flowId !== searchParams.flowId) updates.flow = flowId;

  const isContextNamed = isContextNamedInSearchParams(context, searchParams);
  if (context.type === 'space' && !isContextNamed) {
    updates.space = context.space!.id;
    updates.org = null;
  } else if (context.type === 'organization' && !isContextNamed) {
    updates.org = context.organization!.id;
    updates.space = null;
  } else if (context.type === 'user' || context.type === 'unscoped' || context.type === 'public') {
    if (searchParams.organizationId && isKnownOrganization(searchParams.organizationId))
      updates.org = null;
    if (searchParams.spaceId && isKnownSpace(searchParams.spaceId)) updates.space = null;
  }

  if (isEmptyObject(updates)) return null;
  return updates;
};

export const applySearchParamUpdates = (
  search: SearchInput,
  updates: UrlSearchParamUpdates,
): Record<string, string> => {
  const params = toUrlSearchParams(search);
  Object.entries(updates).forEach(([key, value]) => {
    if (value != null) params.set(key, value);
    else params.delete(key);
  });
  return Object.fromEntries(params);
};
