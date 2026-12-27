/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { includeIntegrationResponse } from '#/modules/integration/queries/integrationIncludes';
import { integrationReadRoute } from '#/modules/integration/routes/integrationRead';

export const integrationReadController = makeController(
  integrationReadRoute,
  async (c, respond) => {
    const integration = contextResource<'integration'>(c);
    const loaded = await db.integration.findUniqueOrThrow({
      where: { id: integration.id },
      include: includeIntegrationResponse,
    });
    return respond.ok(loaded);
  },
);
