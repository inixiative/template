/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:segment
 */
import { actionRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import {
  segmentEstimateReachBodySchema,
  segmentEstimateReachResponseSchema,
} from '#/modules/segment/schemas/segmentSchemas';

export const organizationEstimateReachSegmentRoute = actionRoute({
  model: Modules.organization,
  submodel: Modules.segment,
  action: 'estimateReach',
  bodySchema: segmentEstimateReachBodySchema,
  responseSchema: segmentEstimateReachResponseSchema,
  submodelPermission: 'create',
  description:
    'Counts the customers of this organization a candidate segment rule matches today. Nothing is saved.',
});
