/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { spaceCreateIntegrationFamilyRoute } from '#/modules/space/routes/spaceCreateIntegrationFamily';

export const spaceCreateIntegrationFamilyController = makeController(
  spaceCreateIntegrationFamilyRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const integrationFamily = await db.integrationFamily.create({
      data: {
        ...c.req.valid('json'),
        ...{
          ownerModel: 'Space' as const,
          organizationId: space.organizationId,
          spaceId: space.id,
        },
      },
    });
    return respond.created(integrationFamily);
  },
);
