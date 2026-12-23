/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { emailComponentReadResponseSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';

export const emailComponentReadRoute = readRoute({
  model: Modules.emailComponent,
  permission: 'read',
  responseSchema: emailComponentReadResponseSchema,
});
