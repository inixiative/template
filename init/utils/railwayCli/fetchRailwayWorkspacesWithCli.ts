import { execFileAsync } from '../exec';

export const fetchRailwayWorkspacesWithCli = async (): Promise<
  Array<{ id: string; name: string }>
> => {
  const { stdout } = await execFileAsync('railway', ['whoami', '--json'], { encoding: 'utf-8' });
  const whoami = JSON.parse(stdout.trim()) as { workspaces?: Array<{ id: string; name: string }> };
  return whoami.workspaces ?? [];
};
