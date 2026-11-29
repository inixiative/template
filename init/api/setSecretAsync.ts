import { infisicalOperations } from '@inixiative/infra';
import { infisicalClient } from './infisicalClient';

export const setSecretAsync = (
  projectId: string,
  environment: string,
  secretKey: string,
  secretValue: string,
  path = '/',
): Promise<void> =>
  infisicalOperations['secrets.set'](infisicalClient, {
    projectId,
    environment,
    secretPath: path,
    secrets: [{ secretKey, secretValue }],
  });
