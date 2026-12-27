/**
 * @atlas
 * @kind utils
 * @partOf feature:project, primitive:ui
 * @uses none
 */
import type { QueryClient } from '@tanstack/react-query';
import {
  integrationReadManyProjectIntegrationsQueryOptions,
  projectReadManyProjectIntegrationsQueryOptions,
} from '@template/ui/lib/projectContextQueries';

type ProjectIntegrationLink = { projectId: string; integrationId: string };

export const invalidateProjectIntegrationLists = (
  queryClient: QueryClient,
  { projectId, integrationId }: ProjectIntegrationLink,
) => {
  for (const { queryKey } of [
    projectReadManyProjectIntegrationsQueryOptions(projectId),
    integrationReadManyProjectIntegrationsQueryOptions(integrationId),
  ])
    void queryClient.invalidateQueries({ queryKey });
};
