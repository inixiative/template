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
} from '@template/ui/lib/projectContextQueries';

export const buildProjectIntegrationRecord = async (
  projectId: string,
  integration: IntegrationSummaryRecord,
  user: ProjectIntegrationRecord['integration']['user'] = null,
): Promise<ProjectIntegrationRecord> => {
  const { entity } = await buildProjectIntegration({ projectId, integrationId: integration.id });
  return { ...entity.__serialize(), integration: { ...integration, user } };
};
