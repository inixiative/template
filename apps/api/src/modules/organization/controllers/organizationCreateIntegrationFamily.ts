/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationCreateIntegrationFamilyRoute } from '#/modules/organization/routes/organizationCreateIntegrationFamily';

export const organizationCreateIntegrationFamilyController = makeController(
  organizationCreateIntegrationFamilyRoute,
  async (c, respond) => {
    const organization = contextResource<'organization'>(c);
    const integrationFamily = await c.get('db').integrationFamily.create({
      data: {
        ...c.req.valid('json'),
        ...{ ownerModel: 'Organization' as const, organizationId: organization.id },
      },
    });
    return respond.created(integrationFamily);
  },
);
