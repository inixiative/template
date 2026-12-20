/**
 * @atlas
 * @kind controller
 * @partOf feature:auth
 * @uses primitive:routeTemplates, primitive:authz
 */
import { makeController } from '#/lib/utils/makeController';
import { type IdentifyResponse, identifyReadRoute } from '#/modules/identify/routes/identifyRead';

export const identifyReadController = makeController(identifyReadRoute, async (c, respond) => {
  const actor = c.get('permix').getActor();
  if (!actor) throw new Error('identifyRead requires an authenticated actor');
  return respond.ok(actor as IdentifyResponse);
});
