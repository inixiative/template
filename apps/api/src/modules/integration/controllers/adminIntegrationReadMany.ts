/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, superadmin
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeIntegrationResponse } from '#/modules/integration/queries/integrationIncludes';
import { adminIntegrationReadManyRoute } from '#/modules/integration/routes/adminIntegrationReadMany';

export const adminIntegrationReadManyController = makeController(
  adminIntegrationReadManyRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.integration, {
      include: includeIntegrationResponse,
    });
    return respond.ok(data, { pagination });
  },
);
