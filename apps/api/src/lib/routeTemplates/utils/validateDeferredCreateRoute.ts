/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses primitive:authz
 */
import { castArray } from 'lodash-es';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import type { RouteValidationSetup } from '#/lib/routeTemplates/utils/validateRoute';

export const validateDeferredCreateRoute = (
  args: RouteArgs,
  { operationId, skipId }: RouteValidationSetup,
): void => {
  if (args.permission === 'create' && (args.submodel || !skipId)) {
    throw new Error(
      `${operationId}: permission 'create' cannot be checked on a loaded record; use submodelPermission`,
    );
  }

  if (!deferredCreateAuthorization({ ...args, operationId })) return;

  if (args.middleware && castArray(args.middleware).length > 0) {
    throw new Error(
      `${operationId}: deferred create routes cannot declare route middleware (it would run before post-validation create authorization)`,
    );
  }
};
