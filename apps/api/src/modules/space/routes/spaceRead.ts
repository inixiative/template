/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { SpaceScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const spaceReadRoute = readRoute({
  model: Modules.space,
  public: true,
  responseSchema: SpaceScalarSchema.omit({ tenantPermissionRules: true }).strip(),
});
