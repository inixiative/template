/**
 * @atlas
 * @kind controller
 * @partOf feature:project
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { projectReadManyProjectIntegrationsRoute } from '#/modules/project/routes/projectReadManyProjectIntegrations';
import { includeProjectIntegrationResponse } from '#/modules/projectIntegration/queries/projectIntegrationIncludes';

export const projectReadManyProjectIntegrationsController = makeController(
  projectReadManyProjectIntegrationsRoute,
  async (c, respond) => {
    const project = contextResource<'project'>(c);
    const { data, pagination } = await paginate(c, db.projectIntegration, {
      where: { projectId: project.id },
      include: includeProjectIntegrationResponse,
    });
    return respond.ok(data, { pagination });
  },
);
