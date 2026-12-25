/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { lensResponseSchema } from '#/lib/jsonSchema/lensResponseSchema';
import { polymorphicBodyRefinement, readRoute } from '#/lib/routeTemplates';
import { adminEmailTemplateLensQuerySchema } from '#/modules/emailTemplate/schemas/emailTemplateLens.schema';
import { Modules } from '#/modules/modules';

export const adminEmailTemplateLensRoute = readRoute({
  model: Modules.emailTemplate,
  action: 'lens',
  admin: true,
  skipId: true,
  query: adminEmailTemplateLensQuerySchema,
  queryRefinement: polymorphicBodyRefinement('EmailTemplate', 'ownerModel'),
  responseSchema: lensResponseSchema,
  description:
    "The authoring lens for a template slug at any owner: the projection (recipient, sender, data, system) narrowed by the slug's default-tier lens, plus owner-scoped sourceValues and facet decoration for the variable picker and rule builder.",
});
