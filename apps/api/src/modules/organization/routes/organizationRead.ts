/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { organizationPublicSchema } from '#/modules/organization/schemas/organizationPublicSchema';

export const organizationReadRoute = readRoute({
  model: Modules.organization,
  public: true,
  responseSchema: organizationPublicSchema,
});
