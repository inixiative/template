/**
 * @atlas
 * @kind service
 * @partOf feature:integrations
 * @uses infrastructure:redis, primitive:errors
 */
import { createHash, randomBytes } from 'node:crypto';
import { redisClient, redisNamespace } from '@template/db';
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
