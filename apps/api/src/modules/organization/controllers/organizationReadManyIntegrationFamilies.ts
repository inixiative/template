/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma, feature:integrations
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { organizationReadManyIntegrationFamiliesRoute } from '#/modules/organization/routes/organizationReadManyIntegrationFamilies';

export const organizationReadManyIntegrationFamiliesController = makeController(
  organizationReadManyIntegrationFamiliesRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.integrationFamily, {
      where: submodelOwnerWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
