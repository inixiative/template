/**
 * @atlas
 * @kind controller
 * @partOf feature:project
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { includeProjectIntegrationResponse } from '#/modules/projectIntegration/queries/projectIntegrationIncludes';
import { projectIntegrationReadRoute } from '#/modules/projectIntegration/routes/projectIntegrationRead';

export const projectIntegrationReadController = makeController(
  projectIntegrationReadRoute,
  async (c, respond) => {
    const projectIntegration = contextResource<'projectIntegration'>(c);
    const loaded = await db.projectIntegration.findUniqueOrThrow({
      where: { id: projectIntegration.id },
      include: includeProjectIntegrationResponse,
    });
    return respond.ok(loaded);
  },
);
