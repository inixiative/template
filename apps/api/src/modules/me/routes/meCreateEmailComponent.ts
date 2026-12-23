/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { createRoute } from '#/lib/routeTemplates';
import { emailComponentCreateBodySchema } from '#/modules/emailComponent/schemas/emailComponentCreate.schema';
import { emailComponentReadResponseSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meCreateEmailComponentRoute = createRoute({
  model: Modules.me,
  submodel: Modules.emailComponent,
  submodelPermission: 'create',
  bodySchema: emailComponentCreateBodySchema,
  responseSchema: emailComponentReadResponseSchema,
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailComponent],
});
