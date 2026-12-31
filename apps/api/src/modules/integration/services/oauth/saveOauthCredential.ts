/**
 * @atlas
 * @kind service
 * @partOf feature:integrations, feature:credentials
 * @uses infrastructure:prisma
 */
import type { OAuthClient } from '@inixiative/integrations/contracts';
import type { exchangeOauthCode } from '@inixiative/integrations/credentials/exchangeOauthCode';
import { db } from '@template/db';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { type SaveCredentialInput, saveCredential } from '#/lib/credentials/saveCredential';

type SaveOauthCredentialInput = Pick<
  SaveCredentialInput,
  'resourceModel' | 'resourceId' | 'name'
> & { app: OAuthClient; tokens: Awaited<ReturnType<typeof exchangeOauthCode>> };

export const saveOauthCredential = async ({
  resourceModel,
  resourceId,
  name,
  app: { clientId, clientSecret },
  tokens: { accessToken, refreshToken: issued, expiresIn, scopes },
}: SaveOauthCredentialInput) => {
  const existing = await db.credential.findFirst({
    where: { resourceModel, resourceId, method: { in: ['oauth2', 'bearer'] } },
    orderBy: { id: 'desc' },
  });
  // why: Google sends a refresh token only on the first consent, so a reconnect keeps the one held
  const refreshToken =
    issued ??
    (existing?.encryptedSecrets !== null &&
    existing?.encryptedSecretsKeyVersion !== null &&
    existing
      ? (await decryptCredential(existing)).oauth?.refreshToken
      : undefined);
  return saveCredential({
    replaces: existing ? { id: existing.id, secretVersion: existing.secretVersion } : undefined,
    resourceModel,
    resourceId,
    name,
    method: refreshToken ? 'oauth2' : 'bearer',
    authenticationStatus: 'connected',
    grantedScopes: scopes,
    expiresAt: expiresIn === null ? null : new Date(Date.now() + expiresIn * 1000),
    secret: {
      token: accessToken,
      ...(refreshToken ? { oauth: { refreshToken, clientId, clientSecret } } : {}),
    },
  });
};
