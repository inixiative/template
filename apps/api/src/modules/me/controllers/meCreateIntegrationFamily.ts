/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { meCreateIntegrationFamilyRoute } from '#/modules/me/routes/meCreateIntegrationFamily';

export const meCreateIntegrationFamilyController = makeController(
  meCreateIntegrationFamilyRoute,
  async (c, respond) => {
    const user = actingUser(c)!;
    const integrationFamily = await db.integrationFamily.create({
      data: { ...c.req.valid('json'), ...{ ownerModel: 'User' as const, userId: user.id } },
    });
    return respond.created(integrationFamily);
  },
);
