/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:segment
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import {
  segmentMembershipListFilterLens,
  segmentMembershipSchema,
} from '#/modules/segment/schemas/segmentSchemas';

export const organizationReadManySegmentMembershipsRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.segmentMembership,
  many: true,
  paginate: true,
  filterLens: segmentMembershipListFilterLens,
  responseSchema: segmentMembershipSchema,
  permission: 'read',
});
