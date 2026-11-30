import { fetchAllRailwayNodes, railwayOperations } from '@inixiative/infra/railway';
import { railwayClient } from './railwayClient';

export const verifyRailwayServiceGitHubSource = async ({
  projectId,
  serviceId,
  environmentId,
  repo,
  branch,
}: {
  projectId: string;
  serviceId: string;
  environmentId: string;
  repo: string;
  branch: string;
}): Promise<boolean> => {
  const service = await railwayOperations['services.read'](railwayClient, { serviceId });
  if (service.projectId !== projectId)
    throw new Error('Railway service does not belong to the configured project');
  const { sourceRepo, sourceImage } = await railwayOperations['serviceInstances.read'](
    railwayClient,
    { serviceId, environmentId },
  );
  if (sourceImage || (sourceRepo && sourceRepo !== repo))
    throw new Error('Railway source repository does not match; existing source preserved');
  const triggers = await fetchAllRailwayNodes((page) =>
    railwayOperations['deploymentTriggers.list'](railwayClient, {
      ...page,
      projectId,
      serviceId,
      environmentId,
    }),
  );
  if (triggers.length === 0) return false;
  const [trigger] = triggers;
  if (
    sourceRepo !== repo ||
    triggers.length !== 1 ||
    trigger?.repository !== repo ||
    trigger.branch !== branch ||
    trigger.provider !== 'github'
  )
    throw new Error('Railway source branch or triggers do not match; existing source preserved');
  return true;
};
