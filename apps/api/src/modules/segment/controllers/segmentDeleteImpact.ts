/**
 * @atlas
 * @kind controller
 * @partOf feature:segment
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { fetchDeleteImpact } from '#/lib/deleteImpact/fetchDeleteImpact';
import { makeController } from '#/lib/utils/makeController';
import { segmentDeleteImpactRoute } from '#/modules/segment/routes/segmentDeleteImpact';

export const segmentDeleteImpactController = makeController(
  segmentDeleteImpactRoute,
  async (c, respond) => {
    const segment = contextResource<'segment'>(c);
    return respond.ok(await fetchDeleteImpact('Segment', segment));
  },
);
