/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { spaceUserCreateIntegrationFamilyRoute } from '#/modules/spaceUser/routes/spaceUserCreateIntegrationFamily';

export const spaceUserCreateIntegrationFamilyController = makeController(
  spaceUserCreateIntegrationFamilyRoute,
  async (c, respond) => {
    const member = contextResource<'spaceUser'>(c);
    const integrationFamily = await db.integrationFamily.create({
      data: {
        ...c.req.valid('json'),
        ...{
          ownerModel: 'SpaceUser' as const,
          organizationId: member.organizationId,
          spaceId: member.spaceId,
          userId: member.userId,
        },
      },
    });
    return respond.created(integrationFamily);
  },
);
