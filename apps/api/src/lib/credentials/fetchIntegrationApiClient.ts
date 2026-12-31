/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { type ApiClient, ApiError, type ApiSend } from '@inixiative/api-client';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { providerAuthenticatesThroughIntegrationFamily } from '@inixiative/integrations/catalog/providerAuthenticatesThroughIntegrationFamily';
import { credentialMethodSchema, isRenewableMethod } from '@inixiative/integrations/contracts';
import { credentialAuth } from '@inixiative/integrations/credentials/credentialAuth';
import { db } from '@template/db';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { renewCredential } from '#/lib/credentials/renewCredential';

const RENEW_BEFORE_EXPIRY_MS = 5 * 60_000;

export const fetchIntegrationApiClient = async (
  integrationId: string,
  { send }: { send?: ApiSend } = {},
): Promise<ApiClient> => {
  const { enabled, provider, integrationFamilyId } = await db.integration.findUniqueOrThrow({
    where: { id: integrationId },
  });
  const definition = findProvider(provider);
  if (!enabled || !definition?.apiBaseUrl) throw new ApiError('integration_unavailable', 409);

  const familySignsIn =
    integrationFamilyId && providerAuthenticatesThroughIntegrationFamily(provider);
  let credential = await db.credential.findFirst({
    where: {
      OR: [
        { resourceIntegrationId: integrationId },
        ...(familySignsIn ? [{ resourceIntegrationFamilyId: integrationFamilyId }] : []),
      ],
    },
    orderBy: [{ resourceModel: 'asc' }, { id: 'desc' }],
  });
  if (!credential || credential.authenticationStatus === 'needsAuthentication')
    throw new ApiError('authentication_required', 409);

  const { expiresAt } = credential;
  if (
    isRenewableMethod(credential.method) &&
    expiresAt &&
    expiresAt.getTime() < Date.now() + RENEW_BEFORE_EXPIRY_MS
  ) {
    try {
      credential = await renewCredential(credential, send);
    } catch (error) {
      const stillValid = expiresAt.getTime() > Date.now();
      const rejected = error instanceof ApiError && error.code === 'renewal_rejected';
      if (!stillValid || rejected) throw error;
    }
  }

  if (credential.expiresAt && credential.expiresAt.getTime() <= Date.now())
    throw new ApiError('authentication_required', 409);

  const { token } = await decryptCredential(credential);
  return {
    baseUrl: definition.apiBaseUrl,
    auth: credentialAuth({
      provider: definition.key,
      method: credentialMethodSchema.parse(credential.method),
      token: async () => token,
    }),
    ...(send ? { send } : {}),
  };
};
