/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { lensResponseSchema } from '#/lib/jsonSchema/lensResponseSchema';
import { polymorphicBodyRefinement, readRoute } from '#/lib/routeTemplates';
import { validateAuthenticatedMiddleware } from '#/middleware/auth/validateAuthenticatedMiddleware';
import { communicationLogReadLensQuerySchema } from '#/modules/communicationLog/schemas/communicationLogReadLensQuerySchema';
import { Modules } from '#/modules/modules';

export const communicationLogReadLensRoute = readRoute({
  model: Modules.communicationLog,
  action: 'readLens',
  skipId: true,
  selfAuthorized: 'communicationLogReadLens',
  middleware: [validateAuthenticatedMiddleware],
  query: communicationLogReadLensQuerySchema,
  queryRefinement: polymorphicBodyRefinement('CommunicationLog', 'ownerModel'),
  responseSchema: lensResponseSchema,
  description:
    'The list-filter lens for communication logs at the requested owner perspective, with template and component slug sources scoped to the owner cascade and caller read permissions.',
});
