/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:segment
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { segmentLensResponseSchema } from '#/modules/segment/schemas/segmentLensSchema';

export const organizationLensSegmentRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.segment,
  submodelPermission: 'create',
  action: 'lens',
  responseSchema: segmentLensResponseSchema,
  description:
    'What the rule editor for a segment of this organization is drawn from: the fields a rule may read, the tags and segments it may name, and what each is called.',
});
