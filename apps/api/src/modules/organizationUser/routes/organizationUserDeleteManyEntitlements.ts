/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, primitive:authz
 */
import { memberRoleWrite } from '@template/permissions/rebac/rebacSchemaRules';
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const organizationUserDeleteManyEntitlementsRoute = deleteRoute({
  model: Modules.organizationUser,
  submodel: Modules.entitlement,
  many: true,
  permission: memberRoleWrite('organization'),
  description: "Removes a member's entitlements by id.",
});
