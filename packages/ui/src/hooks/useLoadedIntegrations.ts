/**
 * @atlas
 * @kind hook
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import { useQueries } from '@tanstack/react-query';
import type { ConnectableIntegrationScope } from '@template/ui/lib/projectContextQueries';
import { keyBy } from 'es-toolkit';

// why: never fetches; each scope's own `Skeleton` loads it, and a scope that failed has no rows here
export const useLoadedIntegrations = (scopes: ConnectableIntegrationScope[]) =>
  useQueries({
    queries: scopes.map(({ queryKey, queryFn }) => ({ queryKey, queryFn, enabled: false })),
    combine: (results) => ({
      integrationsById: keyBy(
        results.flatMap(({ data }) => data?.data ?? []),
        (integration) => integration.id,
      ),
      hasLoadedAll: results.every(({ data }) => data !== undefined),
    }),
  });
