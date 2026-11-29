import { execFileAsync } from '../exec';
import { railwayCliOptions } from './railwayCliOptions';

export const fetchRailwayRenderedVariablesWithCli = async ({
  projectId,
  serviceId,
  environmentName,
}: {
  projectId: string;
  serviceId: string;
  environmentName: string;
}): Promise<Record<string, string>> => {
  const { stdout } = await execFileAsync(
    'railway',
    ['variables', 'list', '-s', serviceId, '-e', environmentName, '--json'],
    railwayCliOptions(projectId),
  );
  return JSON.parse(stdout.trim());
};
