/**
 * @atlas
 * @kind registry
 * @partOf primitive:shared
 * @uses none
 */

import type { Provider } from '@template/db/generated/client/enums';

/** `projectPerUser`: one on a project for each user, and one with no user. */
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
