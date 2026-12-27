/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { spacePublicSchema } from '#/modules/space/schemas/spacePublicSchema';

export const spaceReadRoute = readRoute({
  model: Modules.space,
  public: true,
  responseSchema: spacePublicSchema,
});
