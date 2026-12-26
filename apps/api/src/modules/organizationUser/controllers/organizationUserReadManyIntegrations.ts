/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma, feature:integrations
 */
import type { Prisma } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { includeIntegrationResponse } from '#/modules/integration/queries/integrationIncludes';
import { organizationUserReadManyIntegrationsRoute } from '#/modules/organizationUser/routes/organizationUserReadManyIntegrations';

export const organizationUserReadManyIntegrationsController = makeController(
  organizationUserReadManyIntegrationsRoute,
  async (c, respond) => {
    const db = c.get('db');
    const { data, pagination } = await paginate<
      typeof db.integration,
      Prisma.IntegrationGetPayload<{ include: typeof includeIntegrationResponse }>
    >(c, db.integration, {
      include: includeIntegrationResponse,
      where: submodelOwnerWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
