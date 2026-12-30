/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:segment
 */

import { readRoute } from '#/lib/routeTemplates';
import { lensResponseSchema } from '#/lib/routeTemplates/lensResponseSchema';
import { Modules } from '#/modules/modules';

export const organizationReadLensSegmentRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.segment,
  submodelPermission: 'create',
  action: 'readLens',
  responseSchema: lensResponseSchema,
  description:
    "The authoring lens for a segment of this organization: the fields a rule may read, the tags and segments it may name, and the picker's presets and labels.",
});
