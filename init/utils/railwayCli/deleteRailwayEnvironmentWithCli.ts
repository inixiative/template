import { execFileAsync } from '../exec';
import { railwayCliOptions } from './railwayCliOptions';

export const deleteRailwayEnvironmentWithCli = async ({
  projectId,
  name,
}: {
  projectId: string;
  name: string;
}): Promise<void> => {
  await execFileAsync(
    'railway',
    ['environment', 'delete', name, '--yes', '--json'],
    railwayCliOptions(projectId),
  );
};
