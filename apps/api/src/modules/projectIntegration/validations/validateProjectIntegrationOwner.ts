/**
 * @atlas
 * @kind validator
 * @partOf feature:project
 * @uses infrastructure:prisma, primitive:errors
 */
import type { ProjectIntegration } from '@template/db/generated/client/client';
import {
  type LinkedIntegrationBoundary,
  type OwnerScopeBoundary,
  projectIntegrationOwnerViolation,
} from '@template/shared/integrations/projectIntegrationOwner';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { extractRelationId, type RelationConnectInput } from '#/hooks/shared/extractRelationId';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';

type ProjectBoundaryRow = OwnerScopeBoundary & { id: string };
type IntegrationBoundaryRow = LinkedIntegrationBoundary & { id: string };

const OWNER_BOUNDARY_SELECT = {
  id: true,
  organizationId: true,
  spaceId: true,
  userId: true,
} as const;

export type ProjectIntegrationCreateRow = Partial<ProjectIntegration> & {
  project?: RelationConnectInput;
  integration?: RelationConnectInput;
};

const validateProjectIntegrationPair = (
  projectId: string,
  integrationId: string,
  projectsById: Record<string, ProjectBoundaryRow>,
  integrationsById: Record<string, IntegrationBoundaryRow>,
): void => {
  const project = projectsById[projectId];
  if (!project) {
    throw makeError({ status: 422, message: `Project ${projectId} not found` });
  }
  const integration = integrationsById[integrationId];
  if (!integration) {
    throw makeError({ status: 422, message: `Integration ${integrationId} not found` });
  }

  const violation = projectIntegrationOwnerViolation(project, integration);
  if (violation) {
    throw makeError({ status: 422, message: violation });
  }
};

export const validateProjectIntegrationOwner = async (
  rows: readonly ProjectIntegrationCreateRow[],
): Promise<void> => {
  const pending: { projectId: string; integrationId: string }[] = [];
  for (const row of rows) {
    const projectId = extractRelationId(
      'ProjectIntegration',
      row.projectId,
      row.project,
      'projectId',
    );
    const integrationId = extractRelationId(
      'ProjectIntegration',
      row.integrationId,
      row.integration,
      'integrationId',
    );
    if (projectId && integrationId) pending.push({ projectId, integrationId });
  }
  if (!pending.length) return;

  const uniqueProjectIds = uniqMap(pending, (row) => row.projectId);
  const uniqueIntegrationIds = uniqMap(pending, (row) => row.integrationId);

  const [projectsById, integrationsById] = await Promise.all([
    fetchRowsById<ProjectBoundaryRow>('Project', uniqueProjectIds, OWNER_BOUNDARY_SELECT),
    fetchRowsById<IntegrationBoundaryRow>('Integration', uniqueIntegrationIds, {
      ...OWNER_BOUNDARY_SELECT,
      provider: true,
    }),
  ]);

  for (const { projectId, integrationId } of pending) {
    validateProjectIntegrationPair(projectId, integrationId, projectsById, integrationsById);
  }
};
