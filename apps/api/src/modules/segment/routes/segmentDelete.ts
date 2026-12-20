/**
 * @atlas
 * @kind route
 * @partOf feature:segment
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { segmentReadResponseSchema } from '#/modules/segment/schemas/segmentSchemas';

export const segmentDeleteRoute = deleteRoute({
  model: Modules.segment,
  permission: 'manage',
  responseSchema: segmentReadResponseSchema,
});
