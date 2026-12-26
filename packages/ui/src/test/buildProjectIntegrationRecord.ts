/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories
 */
import { buildProjectIntegration } from '@template/db/test';
import type {
  IntegrationSummaryRecord,
  ProjectIntegrationRecord,
  ProjectRecord,
} from '@template/ui/lib/projectContextQueries';
import { omit } from 'es-toolkit';

export const buildProjectIntegrationRecord = async (
  project: ProjectRecord,
  integration: IntegrationSummaryRecord,
  user: ProjectIntegrationRecord['integration']['user'] = null,
): Promise<ProjectIntegrationRecord> => {
  const { entity } = await buildProjectIntegration({
    projectId: project.id,
    integrationId: integration.id,
  });
  return {
    ...entity.__serialize(),
    integration: { ...omit(integration, ['configuration', 'targetEntitlements']), user },
  };
};
