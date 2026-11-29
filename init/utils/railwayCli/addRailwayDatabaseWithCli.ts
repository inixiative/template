import { execFileAsync } from '../exec';
import { railwayCliOptions } from './railwayCliOptions';
import { readRailwayCliJson } from './readRailwayCliJson';

export const addRailwayDatabaseWithCli = async ({
  projectId,
  environmentName,
  database,
}: {
  projectId: string;
  environmentName: string;
  database: 'redis' | 'postgres';
}): Promise<string> => {
  const options = railwayCliOptions(projectId);
  await execFileAsync('railway', ['environment', 'link', environmentName], options);
  const { stdout } = await execFileAsync('railway', ['add', '-d', database, '--json'], options);
  const added = readRailwayCliJson(stdout);
  return String(added.serviceId ?? added.id);
};
