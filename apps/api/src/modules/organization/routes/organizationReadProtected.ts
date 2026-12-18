/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { OrganizationScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const organizationReadProtectedRoute = readRoute({
  model: Modules.organization,
  action: 'protected',
  responseSchema: OrganizationScalarSchema,
  permission: 'read',
});
