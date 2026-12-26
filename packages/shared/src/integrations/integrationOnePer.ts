/**
 * @atlas
 * @kind registry
 * @partOf primitive:shared
 * @uses none
 */

import type { Provider } from '@template/db/generated/client/enums';

/**
 * `projectPerUser`: one on a project for each user, and one with no user. Naming it also lets a
 * person's own integration link to a project no person owns. Name it instead of `project`.
 */
export type IntegrationOnePerScope = 'owner' | 'project' | 'projectPerUser';

export const INTEGRATION_ONE_PER: Partial<Record<Provider, readonly IntegrationOnePerScope[]>> = {
  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific one-per providers below
  // ==========================================================================
};

export const isIntegrationOnePer = (
  provider: Provider | null | undefined,
  scope: IntegrationOnePerScope,
): boolean => !!provider && (INTEGRATION_ONE_PER[provider]?.includes(scope) ?? false);

export const isAnyProviderOnePer = (scope: IntegrationOnePerScope): boolean =>
  Object.values(INTEGRATION_ONE_PER).some((scopes) => scopes.includes(scope));
