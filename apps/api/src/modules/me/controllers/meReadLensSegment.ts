/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:segment
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { meReadLensSegmentRoute } from '#/modules/me/routes/meReadLensSegment';
import { fetchSegmentLens } from '#/modules/segment/services/fetchSegmentLens';

export const meReadLensSegmentController = makeController(
  meReadLensSegmentRoute,
  async (c, respond) => respond.ok(await fetchSegmentLens('User', actingUser(c)!.id)),
);
