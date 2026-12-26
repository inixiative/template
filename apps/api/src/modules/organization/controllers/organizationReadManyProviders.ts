/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:customer
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeProvider } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { organizationReadManyProvidersRoute } from '#/modules/organization/routes/organizationReadManyProviders';

export const organizationReadManyProvidersController = makeController(
  organizationReadManyProvidersRoute,
  async (c, respond) => {
    const organization = contextResource<'organization'>(c);

    const { data, pagination } = await paginate(c, db.customerRelationship, {
      where: { customerOrganizationId: organization.id },
      include: includeProvider,
    });

    return respond.ok(data, { pagination });
  },
);
