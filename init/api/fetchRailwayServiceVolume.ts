import { railwayOperations } from '@inixiative/infra/railway';
import { fetchAllRailwayNodes } from './fetchAllRailwayNodes';
import { railwayClient } from './railwayClient';

export const fetchRailwayServiceVolume = async (projectId: string, serviceName: string) => {
  const volumes = await fetchAllRailwayNodes((page) =>
    railwayOperations['volumes.list'](railwayClient, { ...page, projectId }),
  );
  return volumes.find((volume) => volume.name.includes(serviceName)) ?? volumes.at(-1) ?? null;
};
