import { ApiError } from '@inixiative/api-client';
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
  }).catch((error: unknown) => {
    // why: api-client redacts only what auth added; Infisical's error message may echo the body.
    if (error instanceof ApiError && secretValue && error.detail?.includes(secretValue))
      error.detail = error.detail.replaceAll(secretValue, '[REDACTED]');
    throw error;
  });
