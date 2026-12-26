/**
 * @atlas
 * @kind controller
 * @partOf feature:project
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */

import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { projectCreateProjectIntegrationRoute } from '#/modules/project/routes/projectCreateProjectIntegration';
import { includeProjectIntegrationResponse } from '#/modules/projectIntegration/queries/projectIntegrationIncludes';
import { upsertProjectIntegration } from '#/modules/projectIntegration/services/upsertProjectIntegration';

export const projectCreateProjectIntegrationController = makeController(
  projectCreateProjectIntegrationRoute,
  async (c, respond) => {
    const project = contextResource<'project'>(c);
    const { integrationId } = c.req.valid('json');

    const integration = await db.integration.findFirst({ where: { id: integrationId } });
    if (!integration) throw makeError({ status: 404, message: 'Integration not found' });

    const { id } = await upsertProjectIntegration(c.get('permix'), integration, {
      projectId: project.id,
    });
    const linked = await db.projectIntegration.findUniqueOrThrow({
      where: { id },
      include: includeProjectIntegrationResponse,
    });
    return respond.created(linked);
  },
);
