/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { OrganizationScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const organizationReadRoute = readRoute({
  model: Modules.organization,
  public: true,
  responseSchema: OrganizationScalarSchema.omit({ tenantPermissionRules: true }).strip(),
});
