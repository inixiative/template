import { railwayOperations } from '@inixiative/infra/railway';
import { fetchAllRailwayNodes } from './fetchAllRailwayNodes';
import { railwayClient } from './railwayClient';

export const fetchRailwayEnvironments = (projectId: string) =>
  fetchAllRailwayNodes((page) =>
    railwayOperations['environments.list'](railwayClient, { ...page, projectId }),
  );
