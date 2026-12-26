/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:project
 * @uses primitive:routeTemplates, primitive:authz, infrastructure:prisma
 */

import { andWhere } from '@inixiative/json-rules';
import { db } from '@template/db';
import { IntegrationResourceStatus } from '@template/db/generated/client/enums';
import { contextResource } from '#/lib/context/contextResource';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { integrationReadManyProjectIntegrationsRoute } from '#/modules/integration/routes/integrationReadManyProjectIntegrations';

export const integrationReadManyProjectIntegrationsController = makeController(
  integrationReadManyProjectIntegrationsRoute,
  async (c, respond) => {
    const integration = contextResource<'integration'>(c);
    const admittedWhere = await fetchAdmittedRecordsWhere(c, 'projectIntegration', {
      all: ['read', { rel: 'project', action: 'read' }],
    });

    const { data, pagination } = await paginate(c, db.projectIntegration, {
      where: andWhere([{ integrationId: integration.id }, admittedWhere]),
      include: {
        project: true,
        projectIntegrationResources: {
          where: {
            integrationResource: { status: { not: IntegrationResourceStatus.untracked } },
          },
        },
      },
    });
    return respond.ok(data, { pagination });
  },
);
