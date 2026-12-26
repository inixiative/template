/**
 * @atlas
 * @kind route
 * @partOf feature:project, superadmin
 * @uses primitive:routeTemplates
 */
import { ProjectIntegrationScalarSchema } from '@template/db';
import { labelledId, lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { labelledIntegration } from '#/modules/integration/schemas/integrationSchemas';
import { Modules } from '#/modules/modules';

export const adminProjectIntegrationReadManyRoute = readRoute({
  model: Modules.projectIntegration,
  many: true,
  paginate: true,
  skipId: true,
  admin: true,
  filterLens: {
    parent: lensFor('ProjectIntegration'),
    root: {
      relations: {
        project: labelledId(),
        integration: labelledIntegration,
      },
    },
  },
  responseSchema: ProjectIntegrationScalarSchema,
});
