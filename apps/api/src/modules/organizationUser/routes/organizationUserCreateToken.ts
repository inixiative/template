/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:auth
 */

import { createRoute, permissionsBodyRefinement } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import {
  tokenCreateBodySchema,
  tokenCreateResponseSchema,
} from '#/modules/token/schemas/tokenSchemas';

export const organizationUserCreateTokenRoute = createRoute({
  model: Modules.organizationUser,
  submodel: Modules.token,
  selfAuthorized: 'organizationUserCreateToken',
  bodyRefinement: permissionsBodyRefinement,
  bodySchema: tokenCreateBodySchema,
  responseSchema: tokenCreateResponseSchema,
});
