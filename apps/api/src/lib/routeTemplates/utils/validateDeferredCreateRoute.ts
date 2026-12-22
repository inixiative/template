/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';

export const validateDeferredCreateRoute = (
  args: RouteArgs,
  { operationId, skipId }: { operationId: string; skipId: boolean },
): void => {
  if (!skipId && !args.submodel && args.permission === 'create') {
    throw new Error(
      `${operationId}: top-level permission 'create' cannot be used on a route with a loaded :id resource`,
    );
  }

  deferredCreateAuthorization(args);
};
