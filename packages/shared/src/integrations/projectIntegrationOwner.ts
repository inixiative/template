/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations, feature:project
 * @uses none
 */
export type OwnerScopeBoundary = {
  organizationId: string | null;
  spaceId: string | null;
  userId: string | null;
};

/**
 * Checks whether an Integration can legally link to a Project under the tenant
 * containment rules. Returns a 422-safe violation message or `null` when valid.
 */
export const projectIntegrationOwnerViolation = (
  project: OwnerScopeBoundary,
  integration: OwnerScopeBoundary,
): string | null => {
  if (project.organizationId !== integration.organizationId) {
    return 'Project and Integration must belong to the same organization';
  }
  if (integration.spaceId !== null && project.spaceId !== integration.spaceId) {
    return 'Space-scoped Integration can only attach to a Project in the same space';
  }
  if (integration.userId !== null && project.userId !== integration.userId) {
    return 'User-scoped Integration can only attach to a Project owned by the same user';
  }
  if (project.organizationId === null && project.userId !== integration.userId) {
    return 'Personal Project and Integration must belong to the same user';
  }
  return null;
};

export const isProjectCompatibleWithIntegration = (
  project: OwnerScopeBoundary,
  integration: OwnerScopeBoundary,
): boolean => projectIntegrationOwnerViolation(project, integration) === null;
