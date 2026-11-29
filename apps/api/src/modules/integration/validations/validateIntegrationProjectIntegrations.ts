/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations, feature:project
 * @uses primitive:errors
 */
import { makeError } from '#/lib/errors';
import type { IntegrationCreateProjectIntegrationInput } from '#/modules/integration/schemas/integrationProjectIntegrationSchemas';

const MAX_PROJECT_INTEGRATIONS_PER_REQUEST = 200;

export const validateIntegrationProjectIntegrations = (
  entries: readonly IntegrationCreateProjectIntegrationInput[],
): void => {
  if (entries.length === 0) {
    throw makeError({
      status: 422,
      message: 'At least one ProjectIntegration entry is required',
    });
  }
  if (entries.length > MAX_PROJECT_INTEGRATIONS_PER_REQUEST) {
    throw makeError({
      status: 422,
      message: `At most ${MAX_PROJECT_INTEGRATIONS_PER_REQUEST} ProjectIntegration entries may be sent at once`,
    });
  }

  const seenProjectIds = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    const hasProjectId = entry.projectId !== undefined;
    const hasProject = entry.project !== undefined;
    if (hasProjectId === hasProject) {
      throw makeError({
        status: 422,
        message: `Entry ${index} must specify exactly one of projectId or project`,
      });
    }
    if (entry.projectId) {
      if (seenProjectIds.has(entry.projectId)) {
        throw makeError({
          status: 422,
          message: `Duplicate projectId ${entry.projectId} in request`,
        });
      }
      seenProjectIds.add(entry.projectId);
    }

    const resourceInputs = entry.projectIntegrationResources ?? [];
    const seenIntegrationResourceIds = new Set<string>();
    let identityCount = 0;
    for (const resourceInput of resourceInputs) {
      if (seenIntegrationResourceIds.has(resourceInput.integrationResourceId)) {
        throw makeError({
          status: 422,
          message: `Duplicate integrationResourceId ${resourceInput.integrationResourceId} in entry ${index}`,
        });
      }
      seenIntegrationResourceIds.add(resourceInput.integrationResourceId);
      if (resourceInput.isIdentity) identityCount += 1;
    }
    if (identityCount > 1) {
      throw makeError({
        status: 422,
        message: `Entry ${index} may mark at most one ProjectIntegrationResource as isIdentity`,
      });
    }
  }
};
