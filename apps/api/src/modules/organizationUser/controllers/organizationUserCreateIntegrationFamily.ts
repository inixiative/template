/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationUserCreateIntegrationFamilyRoute } from '#/modules/organizationUser/routes/organizationUserCreateIntegrationFamily';

export const organizationUserCreateIntegrationFamilyController = makeController(
  organizationUserCreateIntegrationFamilyRoute,
  async (c, respond) => {
    const member = contextResource<'organizationUser'>(c);
    const integrationFamily = await db.integrationFamily.create({
      data: {
        ...c.req.valid('json'),
        ...{
          ownerModel: 'OrganizationUser' as const,
          organizationId: member.organizationId,
          userId: member.userId,
        },
      },
    });
    return respond.created(integrationFamily);
  },
);
