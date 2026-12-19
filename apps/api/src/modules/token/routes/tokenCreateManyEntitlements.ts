/**
 * @atlas
 * @kind route
 * @partOf feature:auth
 * @uses primitive:routeTemplates, primitive:authz
 */
import { EntitlementScalarSchema } from '@template/db';
import { TokenAction } from '@template/permissions/client';
import { entitlementInputSchema } from '@template/permissions/rebac';
import { createRoute, permissionsBodyRefinement } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { Modules } from '#/modules/modules';

export const tokenCreateManyEntitlementsRoute = createRoute({
  model: Modules.token,
  submodel: Modules.entitlement,
  many: true,
  middleware: [validatePermission(TokenAction.manage)],
  description: 'Grants entitlements to a token; answers with every entitlement it holds.',
  bodyRefinement: permissionsBodyRefinement,
  bodySchema: entitlementInputSchema,
  responseSchema: EntitlementScalarSchema,
});
