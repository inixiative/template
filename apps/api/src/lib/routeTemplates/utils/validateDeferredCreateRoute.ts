/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses infrastructure:prisma
 */
import { isAccessorName } from '@template/db';
import { castArray } from 'lodash-es';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import type { RouteValidationSetup } from '#/lib/routeTemplates/utils/validateRoute';

export const validateDeferredCreateRoute = (
  args: RouteArgs,
  { operationId, skipId }: RouteValidationSetup,
): void => {
  const action = args.submodel ? args.submodelPermission : args.permission;
  if (action !== 'create') return;

  if (!skipId && !args.submodel) {
    throw new Error(
      `${operationId}: top-level permission 'create' cannot be used on a route with a loaded :id resource`,
    );
  }

  const createdModel = args.submodel ?? args.model;
  if (!isAccessorName(createdModel)) {
    throw new Error(
      `${operationId}: ${args.submodel ? 'submodelPermission' : 'permission'} 'create' requires a model accessor (got '${createdModel}')`,
    );
  }

  if (args.middleware && castArray(args.middleware).length > 0) {
    throw new Error(
      `${operationId}: deferred create routes cannot declare route middleware (it would run before post-validation create authorization)`,
    );
  }
};
