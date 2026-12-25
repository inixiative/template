/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:segment
 */
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { segmentLensResponseSchema } from '#/modules/segment/schemas/segmentLensSchema';

export const meLensSegmentRoute = readRoute({
  model: Modules.me,
  submodel: Modules.segment,
  submodelPermission: 'create',
  action: 'lens',
  responseSchema: segmentLensResponseSchema,
  description:
    'What the rule editor for a segment of the signed-in user is drawn from: the fields a rule may read, the tags and segments it may name, and what each is called.',
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.segment],
});
