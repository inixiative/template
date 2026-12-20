/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */

import { memberRemoval } from '@template/permissions/rebac/rebacSchemaRules';
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const spaceUserDeleteRoute = deleteRoute({
  model: Modules.spaceUser,
  permission: memberRemoval('space'),
});
