/**
 * @atlas
 * @kind hook
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk
 */
import { useQueries } from '@tanstack/react-query';
import { usePrefetchBatchQueries } from '@template/ui/lib/batch/usePrefetchBatchQueries';
import { integrationReadManyProjectIntegrationsQueryOptions } from '@template/ui/lib/projectContextQueries';

type LinkedProject = {
  projectIntegrationId: string;
  projectId: string;
  projectName: string;
};

export type LinkedProjectsSummary = {
  projects: LinkedProject[];
  total: number;
};

export const useLinkedProjects = (integrations: { id: string }[]) => {
  const queries = integrations.map((integration) => ({
    ...integrationReadManyProjectIntegrationsQueryOptions(integration.id),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: { skipErrorToast: true },
  }));
  usePrefetchBatchQueries(queries);
  return useQueries({
    queries,
    combine: (results) => {
      const summaryByIntegrationId = new Map<string, LinkedProjectsSummary>();
      integrations.forEach((integration, index) => {
        const response = results[index]?.data;
        const rows = response?.data ?? [];
        if (!rows.length) return;
        const total = response?.pagination?.total ?? rows.length;
        summaryByIntegrationId.set(integration.id, {
          total: Math.max(total, rows.length),
          projects: rows.map((row) => ({
            projectIntegrationId: row.id,
            projectId: row.projectId,
            projectName: row.project?.name ?? row.projectId,
          })),
        });
      });
      return summaryByIntegrationId;
    },
  });
};
