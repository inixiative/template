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
import { meReadManyIntegrationFamiliesRoute } from '#/modules/me/routes/meReadManyIntegrationFamilies';

export const meReadManyIntegrationFamiliesController = makeController(
  meReadManyIntegrationFamiliesRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.integrationFamily, {
      where: submodelOwnerWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
