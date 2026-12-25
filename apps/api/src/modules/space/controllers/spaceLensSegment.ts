/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:segment
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchSegmentLens } from '#/modules/segment/services/fetchSegmentLens';
import { spaceLensSegmentRoute } from '#/modules/space/routes/spaceLensSegment';

export const spaceLensSegmentController = makeController(
  spaceLensSegmentRoute,
  async (c, respond) => respond.ok(await fetchSegmentLens('Space', contextResource<'space'>(c).id)),
);
