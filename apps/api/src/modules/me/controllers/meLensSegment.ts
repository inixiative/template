/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:segment
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { meLensSegmentRoute } from '#/modules/me/routes/meLensSegment';
import { fetchSegmentLens } from '#/modules/segment/services/fetchSegmentLens';

export const meLensSegmentController = makeController(meLensSegmentRoute, async (c, respond) =>
  respond.ok(await fetchSegmentLens('User', actingUser(c)!.id)),
);
