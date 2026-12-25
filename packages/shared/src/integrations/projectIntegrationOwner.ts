/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations, feature:project
 * @uses none
 */
import type { Provider } from '@template/db/generated/client/enums';
import { isIntegrationOnePer } from '@template/shared/integrations/integrationOnePer';

export type OwnerScopeBoundary = {
  organizationId: string | null;
  spaceId: string | null;
  userId: string | null;
};

export type LinkedIntegrationBoundary = OwnerScopeBoundary & { provider: Provider | null };

/**
 * Checks whether an Integration can legally link to a Project under the tenant
 * containment rules. Returns a 422-safe violation message or `null` when valid.
 */
export const projectIntegrationOwnerViolation = (
  project: OwnerScopeBoundary,
  integration: LinkedIntegrationBoundary,
): string | null => {
  if (project.organizationId !== integration.organizationId) {
    return 'Project and Integration must belong to the same organization';
  }
  if (integration.spaceId !== null && project.spaceId !== integration.spaceId) {
    return 'Space-scoped Integration can only attach to a Project in the same space';
  }
  if (
    integration.userId !== null &&
    project.userId !== null &&
    project.userId !== integration.userId
  ) {
    return "A person's Integration cannot attach to another person's Project";
  }
  if (
    integration.userId !== null &&
    project.userId === null &&
    !isIntegrationOnePer(integration.provider, 'projectPerUser')
  ) {
    return `A shared Project takes its ${integration.provider ?? 'custom'} Integration from its organization or space, not from one person`;
  }
  if (project.organizationId === null && project.userId !== integration.userId) {
    return 'Personal Project and Integration must belong to the same user';
  }
  return null;
};

export const isProjectCompatibleWithIntegration = (
  project: OwnerScopeBoundary,
  integration: LinkedIntegrationBoundary,
): boolean => projectIntegrationOwnerViolation(project, integration) === null;
