import { infisicalOperations } from '@inixiative/infra';
import { infisicalClient } from './infisicalClient';

export const fetchSecret = (
  secretName: string,
  { projectId, environment, path = '/' }: { projectId: string; environment: string; path?: string },
): Promise<string> =>
  infisicalOperations['secrets.read'](infisicalClient, {
    projectId,
    environment,
    secretPath: path,
    secretName,
  });
