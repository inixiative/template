/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { integrationFamilyReadRoute } from '#/modules/integrationFamily/routes/integrationFamilyRead';

export const integrationFamilyReadController = makeController(
  integrationFamilyReadRoute,
  async (c, respond) => respond.ok(contextResource<'integrationFamily'>(c)),
);
