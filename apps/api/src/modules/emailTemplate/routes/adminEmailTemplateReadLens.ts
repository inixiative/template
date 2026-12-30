/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */

import { polymorphicBodyRefinement, readRoute } from '#/lib/routeTemplates';
import { lensResponseSchema } from '#/lib/routeTemplates/lensResponseSchema';
import { adminEmailTemplateReadLensQuerySchema } from '#/modules/emailTemplate/schemas/emailTemplateReadLens.schema';
import { Modules } from '#/modules/modules';

export const adminEmailTemplateReadLensRoute = readRoute({
  model: Modules.emailTemplate,
  action: 'readLens',
  admin: true,
  skipId: true,
  query: adminEmailTemplateReadLensQuerySchema,
  queryRefinement: polymorphicBodyRefinement('EmailTemplate', 'ownerModel'),
  responseSchema: lensResponseSchema,
  description:
    "The authoring lens for a template slug at any owner: the projection (recipient, sender, data, system) narrowed by the slug's default-tier lens, plus owner-scoped sourceValues and facet decoration for the variable picker and rule builder.",
});
