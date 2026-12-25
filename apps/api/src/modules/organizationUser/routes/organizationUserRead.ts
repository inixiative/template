/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { organizationUserReadResponseSchema } from '#/modules/organizationUser/schemas/organizationUserSchemas';

export const organizationUserReadRoute = readRoute({
  model: Modules.organizationUser,
  responseSchema: organizationUserReadResponseSchema,
  permission: 'read',
});
