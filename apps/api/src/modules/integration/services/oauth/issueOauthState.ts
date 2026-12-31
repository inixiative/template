/**
 * @atlas
 * @kind service
 * @partOf feature:integrations
 * @uses infrastructure:redis
 */
import { createHash, randomBytes } from 'node:crypto';
import { redisClient } from '@template/db';
import { integrationSecretsCipher } from '#/lib/credentials/integrationSecretsCipher';
import {
  type OAuthStateRecord,
  oauthStateAad,
  oauthStateHash,
  oauthStateKey,
  oauthStateLifetime,
} from '#/modules/integration/services/oauth/oauthStateRecord';

export const issueOauthState = async (record: Omit<OAuthStateRecord, 'codeVerifier'>) => {
  const state = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(48).toString('base64url');
  const hash = oauthStateHash(state);
  const sealed = integrationSecretsCipher().encrypt(
    { ...record, codeVerifier },
    oauthStateAad(hash),
  );
  await redisClient().setex(oauthStateKey(hash), oauthStateLifetime, JSON.stringify(sealed));
  return { state, codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url') };
};
