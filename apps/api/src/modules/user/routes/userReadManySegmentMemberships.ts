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

export const userReadManySegmentMembershipsRoute = readRoute({
  model: Modules.user,
  submodel: Modules.segmentMembership,
  many: true,
  paginate: true,
  filterLens: segmentMembershipListFilterLens,
  responseSchema: segmentMembershipSchema,
  permission: 'read',
  tags: [OpenApiTags.user, OpenApiTags.segment, OpenApiTags.segmentMembership],
});
