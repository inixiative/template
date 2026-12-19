/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import {
  OrganizationScalarInputSchema,
  OrganizationScalarSchema,
  OrganizationUserScalarSchema,
} from '@template/db';
import { createRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

const responseSchema = OrganizationScalarSchema.extend({
  organizationUser: OrganizationUserScalarSchema,
});

export const organizationCreateRoute = createRoute({
  model: Modules.organization,
  selfAuthorized: 'organizationCreate',
  bodySchema: OrganizationScalarInputSchema.pick({ name: true, slug: true }),
  responseSchema,
});
