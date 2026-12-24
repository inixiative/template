/**
 * @atlas
 * @kind hook
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import { useQueries } from '@tanstack/react-query';
import type {
  ConnectableIntegrationScope,
  IntegrationSummaryRecord,
} from '@template/ui/lib/projectContextQueries';

// why: never fetches; each scope's own `Skeleton` loads it
export const useLoadedIntegrationScopes = (scopes: ConnectableIntegrationScope[]) =>
  useQueries({
    queries: scopes.map(({ queryKey, queryFn }) => ({ queryKey, queryFn, enabled: false })),
    combine: (results) => {
      const integrationsById = new Map<string, IntegrationSummaryRecord>();
      const scopeKeyByIntegrationId = new Map<string, string>();
      results.forEach(({ data }, index) => {
        for (const integration of data?.data ?? []) {
          if (integrationsById.has(integration.id)) continue;
          integrationsById.set(integration.id, integration);
          scopeKeyByIntegrationId.set(integration.id, scopes[index].key);
        }
      });
      return {
        integrationsById,
        scopeKeyByIntegrationId,
        isLoading: results.some((result) => result.isPending),
        isLoaded: results.every((result) => result.isSuccess),
      };
    },
  });
