/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { integrationFamilyDeleteRoute } from '#/modules/integrationFamily/routes/integrationFamilyDelete';

export const integrationFamilyDeleteController = makeController(
  integrationFamilyDeleteRoute,
  async (c, respond) => {
    const integrationFamily = contextResource<'integrationFamily'>(c);
    await db.integrationFamily.update({
      where: { id: integrationFamily.id },
      data: { deletedAt: new Date() },
    });
    return respond.noContent();
  },
);
