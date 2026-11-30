/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma, feature:integrations
 */
import { paginate } from '#/lib/prisma/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { spaceUserReadManyIntegrationFamiliesRoute } from '#/modules/spaceUser/routes/spaceUserReadManyIntegrationFamilies';

export const spaceUserReadManyIntegrationFamiliesController = makeController(
  spaceUserReadManyIntegrationFamiliesRoute,
  async (c, respond) => {
    const db = c.get('db');
    const { data, pagination } = await paginate(c, db.integrationFamily, {
      where: submodelOwnerWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
