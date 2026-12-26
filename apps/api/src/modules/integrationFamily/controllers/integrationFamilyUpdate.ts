/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { integrationFamilyUpdateRoute } from '#/modules/integrationFamily/routes/integrationFamilyUpdate';

export const integrationFamilyUpdateController = makeController(
  integrationFamilyUpdateRoute,
  async (c, respond) => {
    const integrationFamily = contextResource<'integrationFamily'>(c);
    const updated = await db.integrationFamily.update({
      where: { id: integrationFamily.id },
      data: c.req.valid('json'),
    });
    return respond.ok(updated);
  },
);
