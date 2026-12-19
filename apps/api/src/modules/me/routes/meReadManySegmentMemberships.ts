/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:segment
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { segmentMembershipSchema } from '#/modules/segment/schemas/segmentSchemas';

export const meReadManySegmentMembershipsRoute = readRoute({
  model: Modules.me,
  permission: 'read',
  submodel: Modules.segmentMembership,
  many: true,
  skipId: true,
  paginate: true,
  filterLens: { parent: lensFor('SegmentMember') },
  responseSchema: segmentMembershipSchema,
  tags: [OpenApiTags.me, OpenApiTags.segment, OpenApiTags.segmentMembership],
});
