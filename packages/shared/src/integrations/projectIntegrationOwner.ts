/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations, feature:project
 * @uses none
 */
import {
  type OwnerScopeBoundary,
  ownerContainmentViolation,
} from '@template/shared/utils/ownerContainmentViolation';

/**
 * Checks whether an Integration can legally link to a Project under the tenant
 * containment rules. Returns a 422-safe violation message or `null` when valid.
 */
export const projectIntegrationOwnerViolation = (
  project: OwnerScopeBoundary,
  integration: OwnerScopeBoundary,
): string | null =>
  ownerContainmentViolation(
    { label: 'Project', boundary: project },
    { label: 'Integration', boundary: integration },
  );

export const isProjectCompatibleWithIntegration = (
  project: OwnerScopeBoundary,
  integration: OwnerScopeBoundary,
): boolean => projectIntegrationOwnerViolation(project, integration) === null;
