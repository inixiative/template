/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { integrationDeleteRoute } from '#/modules/integration/routes/integrationDelete';

export const integrationDeleteController = makeController(
  integrationDeleteRoute,
  async (c, respond) => {
    const integration = contextResource<'integration'>(c);
    await db.integration.update({ where: { id: integration.id }, data: { deletedAt: new Date() } });
    return respond.noContent();
  },
);
