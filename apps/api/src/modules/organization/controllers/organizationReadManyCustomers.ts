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
import { includeCustomer } from '#/modules/customerRelationship/queries/customerRelationshipIncludes';
import { organizationReadManyCustomersRoute } from '#/modules/organization/routes/organizationReadManyCustomers';

export const organizationReadManyCustomersController = makeController(
  organizationReadManyCustomersRoute,
  async (c, respond) => {
    const organization = contextResource<'organization'>(c);

    const { data, pagination } = await paginate(c, db.customerRelationship, {
      where: { providerOrganizationId: organization.id },
      include: includeCustomer,
    });

    return respond.ok(data, { pagination });
  },
);
