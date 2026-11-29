/**
 * @atlas
 * @kind controller
 * @partOf feature:project
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */

import { contextResource } from '#/lib/context/contextResource';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { projectCreateProjectIntegrationRoute } from '#/modules/project/routes/projectCreateProjectIntegration';
import { upsertProjectIntegration } from '#/modules/projectIntegration/services/upsertProjectIntegration';

export const projectCreateProjectIntegrationController = makeController(
  projectCreateProjectIntegrationRoute,
  async (c, respond) => {
    const db = c.get('db');
    const project = contextResource<'project'>(c);
    const { integrationId } = c.req.valid('json');

    const integration = await db.integration.findFirst({ where: { id: integrationId } });
    if (!integration) throw makeError({ status: 404, message: 'Integration not found' });

    const linked = await upsertProjectIntegration(c.get('permix'), integration, {
      projectId: project.id,
    });

    return respond.created(linked);
  },
);
