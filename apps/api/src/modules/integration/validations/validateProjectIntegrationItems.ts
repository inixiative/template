/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations, feature:project
 * @uses primitive:errors
 */
import { makeError } from '#/lib/errors';
import type { IntegrationCreateProjectIntegrationItem } from '#/modules/integration/schemas/integrationProjectIntegrationSchemas';

const MAX_ITEMS_PER_REQUEST = 200;

export const validateProjectIntegrationItems = (
  items: readonly IntegrationCreateProjectIntegrationItem[],
): void => {
  if (items.length === 0) {
    throw makeError({ status: 422, message: 'At least one ProjectIntegration item is required' });
  }
  if (items.length > MAX_ITEMS_PER_REQUEST) {
    throw makeError({
      status: 422,
      message: `At most ${MAX_ITEMS_PER_REQUEST} ProjectIntegration items may be sent at once`,
    });
  }

  const seenProjectIds = new Set<string>();
  for (const [index, item] of items.entries()) {
    const hasProjectId = item.projectId !== undefined;
    const hasProject = item.project !== undefined;
    if (hasProjectId === hasProject) {
      throw makeError({
        status: 422,
        message: `Item ${index} must specify exactly one of projectId or project`,
      });
    }
    if (item.projectId) {
      if (seenProjectIds.has(item.projectId)) {
        throw makeError({
          status: 422,
          message: `Duplicate projectId ${item.projectId} in request`,
        });
      }
      seenProjectIds.add(item.projectId);
    }

    const resourceInputs = item.resources ?? [];
    const seenIntegrationResourceIds = new Set<string>();
    let identityCount = 0;
    for (const resourceInput of resourceInputs) {
      if (seenIntegrationResourceIds.has(resourceInput.integrationResourceId)) {
        throw makeError({
          status: 422,
          message: `Duplicate integrationResourceId ${resourceInput.integrationResourceId} in item ${index}`,
        });
      }
      seenIntegrationResourceIds.add(resourceInput.integrationResourceId);
      if (resourceInput.isIdentity) identityCount += 1;
    }
    if (identityCount > 1) {
      throw makeError({
        status: 422,
        message: `Item ${index} may mark at most one resource as isIdentity`,
      });
    }
  }
};
