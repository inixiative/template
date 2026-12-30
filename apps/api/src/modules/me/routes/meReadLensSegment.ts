/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:segment
 */

import { readRoute } from '#/lib/routeTemplates';
import { lensResponseSchema } from '#/lib/routeTemplates/lensResponseSchema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadLensSegmentRoute = readRoute({
  model: Modules.me,
  submodel: Modules.segment,
  submodelPermission: 'create',
  action: 'readLens',
  responseSchema: lensResponseSchema,
  description:
    "The authoring lens for a segment of the signed-in user: the fields a rule may read, the tags and segments it may name, and the picker's presets and labels.",
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.segment],
});
