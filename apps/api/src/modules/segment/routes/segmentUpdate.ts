/**
 * @atlas
 * @kind route
 * @partOf feature:segment
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import {
  SEGMENT_CREATE_IMMUTABLE_FIELDS,
  segmentReadResponseSchema,
  segmentUpdateBodySchema,
} from '#/modules/segment/schemas/segmentSchemas';

export const segmentUpdateRoute = updateRoute({
  model: Modules.segment,
  permission: 'manage',
  bodySchema: segmentUpdateBodySchema,
  sanitizeKeys: SEGMENT_CREATE_IMMUTABLE_FIELDS,
  responseSchema: segmentReadResponseSchema,
});
