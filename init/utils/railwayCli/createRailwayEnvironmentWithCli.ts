import { execFileAsync } from '../exec';
import { railwayCliOptions } from './railwayCliOptions';
import { readRailwayCliJson } from './readRailwayCliJson';

export const createRailwayEnvironmentWithCli = async ({
  projectId,
  name,
  sourceEnvironmentId,
}: {
  projectId: string;
  name: string;
  sourceEnvironmentId?: string;
}): Promise<{ id: string; name: string }> => {
  const duplicate = sourceEnvironmentId ? ['--duplicate', sourceEnvironmentId] : [];
  const { stdout } = await execFileAsync(
    'railway',
    ['environment', 'new', name, ...duplicate, '--json'],
    railwayCliOptions(projectId),
  );
  const created = readRailwayCliJson(stdout);
  return { id: String(created.id ?? created.environmentId), name: String(created.name ?? name) };
};
