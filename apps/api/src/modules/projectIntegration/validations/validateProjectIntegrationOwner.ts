/**
 * @atlas
 * @kind validator
 * @partOf feature:project
 * @uses infrastructure:prisma, primitive:errors
 */
import type { ProjectIntegration } from '@template/db/generated/client/client';
import {
  type OwnerScopeBoundary,
  projectIntegrationOwnerViolation,
} from '@template/shared/integrations/projectIntegrationOwner';
import { uniq } from 'lodash-es';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';

type OwnerBoundaryRow = OwnerScopeBoundary & { id: string };

const OWNER_BOUNDARY_SELECT = {
  id: true,
  organizationId: true,
  spaceId: true,
  userId: true,
} as const;

type RelationConnectInput = {
  connect?: { id?: string };
  create?: unknown;
  connectOrCreate?: unknown;
};

export type ProjectIntegrationCreateRow = Partial<ProjectIntegration> & {
  project?: RelationConnectInput;
  integration?: RelationConnectInput;
};

const extractRelationId = (
  directId: string | undefined,
  nested: RelationConnectInput | undefined,
  fieldLabel: 'projectId' | 'integrationId',
): string | undefined => {
  if (typeof directId === 'string' && directId.length > 0) return directId;
  if (!nested) return undefined;
  if (nested.create !== undefined || nested.connectOrCreate !== undefined) {
    throw makeError({
      status: 422,
      message: `ProjectIntegration requires an existing ${fieldLabel}; nested create/connectOrCreate is not allowed`,
    });
  }
  if (typeof nested.connect?.id === 'string' && nested.connect.id.length > 0) {
    return nested.connect.id;
  }
  throw makeError({
    status: 422,
    message: `ProjectIntegration ${fieldLabel} must reference an existing record by id`,
  });
};

const validateProjectIntegrationPair = (
  projectId: string,
  integrationId: string,
  projectsById: Record<string, OwnerBoundaryRow>,
  integrationsById: Record<string, OwnerBoundaryRow>,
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
    const projectId = extractRelationId(row.projectId, row.project, 'projectId');
    const integrationId = extractRelationId(row.integrationId, row.integration, 'integrationId');
    if (projectId && integrationId) pending.push({ projectId, integrationId });
  }
  if (!pending.length) return;

  const uniqueProjectIds = uniq(pending.map((row) => row.projectId));
  const uniqueIntegrationIds = uniq(pending.map((row) => row.integrationId));

  const [projectsById, integrationsById] = await Promise.all([
    fetchRowsById<OwnerBoundaryRow>('Project', uniqueProjectIds, OWNER_BOUNDARY_SELECT),
    fetchRowsById<OwnerBoundaryRow>('Integration', uniqueIntegrationIds, OWNER_BOUNDARY_SELECT),
  ]);

  for (const { projectId, integrationId } of pending) {
    validateProjectIntegrationPair(projectId, integrationId, projectsById, integrationsById);
  }
};
