/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { OrganizationScalarInputSchema, OrganizationScalarSchema } from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const organizationUpdateRoute = updateRoute({
  model: Modules.organization,
  bodySchema: OrganizationScalarInputSchema.pick({ name: true, slug: true }).partial(),
  responseSchema: OrganizationScalarSchema,
  permission: 'manage',
});
