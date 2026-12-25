/**
 * @atlas
 * @kind controller
 * @partOf feature:project
 * @uses primitive:routeTemplates, infrastructure:prisma, primitive:authz
 */
import { ReadAccess } from '@template/db/generated/client/enums';
import { contextResource } from '#/lib/context/contextResource';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeIntegrationForProject } from '#/modules/project/queries/projectIncludes';
import { projectReadManyProjectIntegrationsRoute } from '#/modules/project/routes/projectReadManyProjectIntegrations';

export const projectReadManyProjectIntegrationsController = makeController(
  projectReadManyProjectIntegrationsRoute,
  async (c, respond) => {
    const db = c.get('db');
    const project = contextResource<'project'>(c);
    // why: the rows name people, and anyone at all reads a public project.
    if (project.readAccess === ReadAccess.public)
      await validateRecordPermission(
        c.get('permix'),
        'project',
        { ...project, readAccess: ReadAccess.tenant },
        'read',
      );

    const { data, pagination } = await paginate(c, db.projectIntegration, {
      where: { projectId: project.id },
      include: includeIntegrationForProject,
    });
    return respond.ok(data, { pagination });
  },
);
