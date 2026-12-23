/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import { emailComponentReadResponseSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { emailComponentUpdateBodySchema } from '#/modules/emailComponent/schemas/emailComponentUpdate.schema';
import { Modules } from '#/modules/modules';

export const emailComponentUpdateRoute = updateRoute({
  model: Modules.emailComponent,
  permission: 'manage',
  bodySchema: emailComponentUpdateBodySchema,
  responseSchema: emailComponentReadResponseSchema,
  description:
    'Saves a component edit through the email save path; nested component bodies it carries are written with it and effective dependent templates are validated.',
});
