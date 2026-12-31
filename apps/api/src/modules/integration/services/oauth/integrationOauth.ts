/**
 * @atlas
 * @kind service
 * @partOf feature:integrations, feature:credentials
 * @uses infrastructure:prisma, infrastructure:redis, primitive:errors
 */
import { createHash, randomBytes } from 'node:crypto';
import type { OAuthClient } from '@inixiative/integrations/contracts';
import type { exchangeOauthCode } from '@inixiative/integrations/credentials/exchangeOauthCode';
import { db, redisClient, redisNamespace } from '@template/db';
import {
  decryptCredential,
  type SaveCredentialInput,
  saveCredential,
} from '#/lib/credentials/credentials';
import { makeError } from '#/lib/errors';

const OAUTH_STATE_TTL_SECONDS = 10 * 60;

const stateKey = (userId: string, state: string) =>
  `${redisNamespace.oauthState}:${userId}:${state}`;

export const issueOauthState = async <T extends object>(userId: string, consent: T) => {
  const state = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(48).toString('base64url');
  await redisClient().setex(
    stateKey(userId, state),
    OAUTH_STATE_TTL_SECONDS,
    JSON.stringify({ ...consent, codeVerifier }),
  );
  return { state, codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url') };
};

export const consumeOauthState = async <T extends object>(userId: string, state: string) => {
  const raw = await redisClient().getdel(stateKey(userId, state));
  if (!raw) throw makeError({ status: 400, message: 'state_invalid' });
  return JSON.parse(raw) as T & { codeVerifier: string };
};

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
    issued ?? (existing ? (await decryptCredential(existing)).oauth?.refreshToken : undefined);
  return saveCredential({
    replaces: existing ? { id: existing.id, secretVersion: existing.secretVersion } : undefined,
    resourceModel,
    resourceId,
    name,
    method: refreshToken ? 'oauth2' : 'bearer',
    grantedScopes: scopes,
    expiresAt: expiresIn === null ? null : new Date(Date.now() + expiresIn * 1000),
    secret: {
      token: accessToken,
      ...(refreshToken ? { oauth: { refreshToken, clientId, clientSecret } } : {}),
    },
  });
};
