/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { createRoute, polymorphicBodyRefinement } from '#/lib/routeTemplates';
import { adminEmailComponentCreateBodySchema } from '#/modules/emailComponent/schemas/adminEmailComponentCreate.schema';
import { emailComponentReadResponseSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';

export const adminEmailComponentCreateRoute = createRoute({
  model: Modules.emailComponent,
  admin: true,
  bodySchema: adminEmailComponentCreateBodySchema,
  bodyRefinement: polymorphicBodyRefinement('EmailComponent', 'ownerModel'),
  responseSchema: emailComponentReadResponseSchema,
});
