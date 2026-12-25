/**
 * @atlas
 * @kind route
 * @partOf feature:segment
 * @uses primitive:routeTemplates, primitive:authz
 */
import { SegmentMemberScalarSchema } from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { manualSegmentMembershipItemSchema } from '#/modules/segment/schemas/segmentSchemas';

export const segmentUpdateManySegmentMembersRoute = updateRoute({
  model: Modules.segment,
  submodel: Modules.segmentMember,
  many: true,
  permission: 'manage',
  bodySchema: manualSegmentMembershipItemSchema,
  responseSchema: SegmentMemberScalarSchema,
  tags: [OpenApiTags.segment, OpenApiTags.segmentMember],
  description:
    'Sets customers of the segment by hand. `included` keeps a customer in even when the rule stops matching them, `excluded` keeps them out even when it matches, and `null` lets the rule decide again, starting now.',
});
