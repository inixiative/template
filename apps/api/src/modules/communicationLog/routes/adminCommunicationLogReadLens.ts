/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { lensResponseSchema } from '#/lib/jsonSchema/lensResponseSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const adminCommunicationLogReadLensRoute = readRoute({
  model: Modules.communicationLog,
  action: 'readLens',
  admin: true,
  skipId: true,
  responseSchema: lensResponseSchema,
  description:
    'The filter lens for platform-wide communication logs: filterable fields, template and component sourceValues, and facet decoration.',
});
