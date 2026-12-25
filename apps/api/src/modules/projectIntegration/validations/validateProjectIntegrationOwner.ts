/**
 * @atlas
 * @kind validator
 * @partOf feature:project
 * @uses infrastructure:prisma, primitive:errors
 */
import type { ProjectIntegration } from '@template/db/generated/client/client';
import { projectIntegrationOwnerViolation } from '@template/shared/integrations/projectIntegrationOwner';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { extractRelationId, type RelationConnectInput } from '#/hooks/shared/extractRelationId';
import { foundRow } from '#/hooks/shared/foundRow';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { OWNER_BOUNDARY_SELECT, type OwnerBoundaryRow } from '#/hooks/shared/ownerBoundary';
import { makeError } from '#/lib/errors';

export type ProjectIntegrationCreateRow = Partial<ProjectIntegration> & {
  project?: RelationConnectInput;
  integration?: RelationConnectInput;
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
    fetchRowsById<OwnerBoundaryRow>('Project', uniqueProjectIds, OWNER_BOUNDARY_SELECT),
    fetchRowsById<OwnerBoundaryRow>('Integration', uniqueIntegrationIds, OWNER_BOUNDARY_SELECT),
  ]);

  for (const { projectId, integrationId } of pending) {
    const violation = projectIntegrationOwnerViolation(
      foundRow('Project', projectsById, projectId),
      foundRow('Integration', integrationsById, integrationId),
    );
    if (violation) throw makeError({ status: 422, message: violation });
  }
};
