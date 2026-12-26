/**
 * @atlas
 * @kind route
 * @partOf feature:segment
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ManualSegmentMembership } from '@template/db/generated/client/enums';
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { customerListFilterLens } from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { segmentMemberWithCustomerSchema } from '#/modules/segment/schemas/segmentSchemas';

export const segmentReadManySegmentMembersExcludedRoute = readRoute({
  model: Modules.segment,
  submodel: Modules.segmentMember,
  action: 'excluded',
  many: true,
  paginate: true,
  filterLens: {
    parent: lensFor('SegmentMember'),
    root: {
      relations: { customerRelationship: customerListFilterLens.root },
      where: {
        field: 'manualMembership',
        operator: 'equals',
        value: ManualSegmentMembership.excluded,
      },
    },
  },
  responseSchema: segmentMemberWithCustomerSchema,
  permission: 'read',
  tags: [OpenApiTags.segment, OpenApiTags.segmentMember],
  description: 'The customers excluded from this segment by hand.',
});
