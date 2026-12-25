/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations, feature:project
 * @uses infrastructure:prisma, primitive:errors
 */
import { uniqMap } from '@template/shared/utils/uniqMap';
import { compact, uniq } from 'es-toolkit';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';

export type ProjectIntegrationResourceCheckRow = {
  projectId: string;
  integrationResourceId: string;
  projectIntegrationId: string | null;
};

export const validateProjectIntegrationResources = async (
  rows: readonly ProjectIntegrationResourceCheckRow[],
): Promise<void> => {
  if (!rows.length) return;

  const projectIds = uniqMap(rows, (row) => row.projectId);
  const integrationResourceIds = uniqMap(rows, (row) => row.integrationResourceId);
  const projectIntegrationIds = uniq(compact(rows.map((row) => row.projectIntegrationId)));

  const [projectsById, integrationResourcesById, projectIntegrationsById] = await Promise.all([
    fetchRowsById<{ id: string }>('Project', projectIds, { id: true }),
    fetchRowsById<{ id: string; integrationId: string }>(
      'IntegrationResource',
      integrationResourceIds,
      { id: true, integrationId: true },
    ),
    fetchRowsById<{ id: string; projectId: string; integrationId: string }>(
      'ProjectIntegration',
      projectIntegrationIds,
      { id: true, projectId: true, integrationId: true },
    ),
  ]);

  for (const row of rows) {
    if (!projectsById[row.projectId]) {
      throw makeError({
        status: 422,
        message: `Project ${row.projectId} not found`,
      });
    }
    const integrationResource = integrationResourcesById[row.integrationResourceId];
    if (!integrationResource) {
      throw makeError({
        status: 422,
        message: `IntegrationResource ${row.integrationResourceId} not found`,
      });
    }
    if (!row.projectIntegrationId) continue;

    const projectIntegration = projectIntegrationsById[row.projectIntegrationId];
    if (!projectIntegration) {
      throw makeError({
        status: 422,
        message: `ProjectIntegration ${row.projectIntegrationId} not found`,
      });
    }
    if (projectIntegration.projectId !== row.projectId) {
      throw makeError({
        status: 422,
        message: 'ProjectIntegrationResource projectId must match its ProjectIntegration',
      });
    }
    if (integrationResource.integrationId !== projectIntegration.integrationId) {
      throw makeError({
        status: 422,
        message:
          'ProjectIntegrationResource integrationResource must belong to the same Integration as its ProjectIntegration',
      });
    }
  }
};
