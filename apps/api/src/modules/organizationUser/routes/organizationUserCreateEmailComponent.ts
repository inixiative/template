/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { createRoute } from '#/lib/routeTemplates';
import { emailComponentCreateBodySchema } from '#/modules/emailComponent/schemas/emailComponentCreate.schema';
import { emailComponentReadResponseSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';

export const organizationUserCreateEmailComponentRoute = createRoute({
  model: Modules.organizationUser,
  submodel: Modules.emailComponent,
  submodelPermission: 'create',
  bodySchema: emailComponentCreateBodySchema,
  responseSchema: emailComponentReadResponseSchema,
});
