/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { adminEmailComponentReadManyQuerySchema } from '#/modules/emailComponent/schemas/adminEmailComponentReadMany.schema';
import { emailComponentReadResponseSchema } from '#/modules/emailComponent/schemas/emailComponentRead.schema';
import { Modules } from '#/modules/modules';

export const adminEmailComponentReadManyRoute = readRoute({
  model: Modules.emailComponent,
  many: true,
  paginate: true,
  admin: true,
  query: adminEmailComponentReadManyQuerySchema,
  filterLens: { parent: lensFor('EmailComponent') },
  responseSchema: emailComponentReadResponseSchema,
  description: 'The email components one platform tier holds (default or admin).',
});
