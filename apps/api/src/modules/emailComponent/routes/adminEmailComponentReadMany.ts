/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { emailComponentReadResponseSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';

export const adminEmailComponentReadManyRoute = readRoute({
  model: Modules.emailComponent,
  many: true,
  paginate: true,
  admin: true,
  filterLens: { parent: lensFor('EmailComponent') },
  responseSchema: emailComponentReadResponseSchema,
  description: 'Lists email components across all owners (filter via searchFields).',
});
