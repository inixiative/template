/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:store
 */
import type { AuthenticatedContext, TenantContext } from '@template/ui/store/types/tenant';
import { compact } from 'es-toolkit';

const pair = (column: string, value?: string | null): [string, string] | null =>
  value ? [column, value] : null;

export const isAuthenticatedTenantContext = (
  context: TenantContext,
  userId: string | null,
): context is AuthenticatedContext => {
  if (context.type === 'user') return userId !== null;
  if (context.type === 'organization') return Boolean(context.organization);
  if (context.type === 'space') return Boolean(context.space);
  return false;
};

export const tenantContextToKey = (context: TenantContext, userId?: string | null): string => {
  if (context.type === 'public') return 'public';
  if (context.type === 'user' || context.type === 'unscoped') {
    return [context.type, ...compact([pair('userId', userId)]).flat()].join(':');
  }
  if (context.type === 'organization') {
    return [
      'organization',
      ...compact([pair('organizationId', context.organization?.id), pair('userId', userId)]).flat(),
    ].join(':');
  }
  const organizationId = context.space?.organizationId ?? context.organization?.id;
  return [
    'space',
    ...compact([
      pair('organizationId', organizationId),
      pair('spaceId', context.space?.id),
      pair('userId', userId),
    ]).flat(),
  ].join(':');
};
