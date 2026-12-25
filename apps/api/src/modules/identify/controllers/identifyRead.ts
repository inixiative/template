/**
 * @atlas
 * @kind controller
 * @partOf feature:auth
 * @uses primitive:routeTemplates, primitive:authz
 */
import { makeController } from '#/lib/utils/makeController';
import { type IdentifyResponse, identifyReadRoute } from '#/modules/identify/routes/identifyRead';

export const identifyReadController = makeController(identifyReadRoute, async (c, respond) =>
  respond.ok(c.get('permix').getActor() as IdentifyResponse),
);
