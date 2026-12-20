/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, primitive:authz
 */
import { memberRoleWrite } from '@template/permissions/rebac/rebacSchemaRules';
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const spaceUserDeleteManyEntitlementsRoute = deleteRoute({
  model: Modules.spaceUser,
  submodel: Modules.entitlement,
  many: true,
  permission: memberRoleWrite('space'),
  description: "Removes a space member's entitlements by id.",
});
