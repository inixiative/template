/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { type ApiClient, ApiError } from '@inixiative/api-client';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { credentialMethodSchema } from '@inixiative/integrations/contracts';
import { credentialAuth } from '@inixiative/integrations/credentials/credentialAuth';
import { db } from '@template/db';
import {
  credentialWantsRenewal,
  refuseUnusableCredential,
} from '#/lib/credentials/credentialUsability';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { fetchIntegrationCredential } from '#/lib/credentials/fetchIntegrationCredential';
import { type RenewCredentialOptions, renewCredential } from '#/lib/credentials/renewCredential';
import { databaseNow } from '#/lib/prisma/databaseNow';

export const fetchIntegrationApiClient = async (
  integrationId: string,
  options: Pick<RenewCredentialOptions, 'resolveApp' | 'send'> = {},
): Promise<ApiClient> => {
  const integration = await db.integration.findUniqueOrThrow({ where: { id: integrationId } });
  const definition = findProvider(integration.provider);
  if (!definition?.apiBaseUrl) throw new ApiError('unsupported_operation', 400);
  const credential = await fetchIntegrationCredential(integrationId);
  if (!credential) throw new ApiError('credential_unavailable', 409);

  const now = await databaseNow();
  let active = credential;
  if (credentialWantsRenewal(active, integration.autoRenew, now)) {
    active = await renewCredential(active.id, {
      expectedVersion: active.secretVersion,
      resolveApp: options.resolveApp,
      send: options.send,
    });
  }
  refuseUnusableCredential(active, integration, now);
  const { token } = await decryptCredential(active);
  return {
    baseUrl: definition.apiBaseUrl,
    auth: credentialAuth({
      provider: definition.key,
      method: credentialMethodSchema.parse(active.method),
      token: async () => token,
    }),
    ...(options.send ? { send: options.send } : {}),
  };
};
