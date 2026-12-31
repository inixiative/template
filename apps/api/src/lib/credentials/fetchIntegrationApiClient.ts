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
  isUsableCredential,
  refuseUnusableCredential,
} from '#/lib/credentials/credentialUsability';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { fetchIntegrationCredential } from '#/lib/credentials/fetchIntegrationCredential';
import { type RenewCredentialOptions, renewCredential } from '#/lib/credentials/renewCredential';

const nonBlockingRenewalErrors = new Set([
  'renewal_in_progress',
  'renewal_backoff',
  'renewal_temporarily_unavailable',
]);

export const fetchIntegrationApiClient = async (
  integrationId: string,
  options: Pick<RenewCredentialOptions, 'resolveApp' | 'send'> = {},
): Promise<ApiClient> => {
  const integration = await db.integration.findUniqueOrThrow({ where: { id: integrationId } });
  if (!integration.enabled) throw new ApiError('credential_unavailable', 409);
  const definition = findProvider(integration.provider);
  if (!definition?.apiBaseUrl) throw new ApiError('unsupported_operation', 400);
  const credential = await fetchIntegrationCredential(integrationId);
  if (!credential) throw new ApiError('credential_unavailable', 409);

  const now = await db.now();
  let active = credential;
  if (credentialWantsRenewal(active, integration.autoRenew, now)) {
    try {
      active = await renewCredential(active.id, {
        expectedVersion: active.secretVersion,
        resolveApp: options.resolveApp,
        send: options.send,
      });
    } catch (error) {
      // why: per R-2026-12-25-19, callers keep using a still-usable credential while another renewal runs or backs off.
      if (
        !(
          error instanceof ApiError &&
          nonBlockingRenewalErrors.has(error.code) &&
          isUsableCredential(active, now)
        )
      ) {
        throw error;
      }
    }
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
