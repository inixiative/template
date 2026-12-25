/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:segment
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import {
  segmentMembershipListFilterLens,
  segmentMembershipSchema,
} from '#/modules/segment/schemas/segmentSchemas';

export const meReadManySegmentMembershipsRoute = readRoute({
  model: Modules.me,
  permission: 'read',
  submodel: Modules.segmentMembership,
  many: true,
  skipId: true,
  paginate: true,
  filterLens: segmentMembershipListFilterLens,
  responseSchema: segmentMembershipSchema,
  tags: [OpenApiTags.me, OpenApiTags.segment, OpenApiTags.segmentMembership],
});
