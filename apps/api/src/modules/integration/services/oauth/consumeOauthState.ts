/**
 * @atlas
 * @kind service
 * @partOf feature:integrations
 * @uses infrastructure:redis
 */
import type { IntegrationFamily, Provider } from '@inixiative/integrations/contracts';
import { redisClient } from '@template/db';
import {
  integrationSecretsCipher,
  sealedIntegrationSecretSchema,
} from '#/lib/credentials/integrationSecretsCipher';
import { makeError } from '#/lib/errors';
import {
  type OAuthStateRecord,
  type OAuthTarget,
  oauthStateAad,
  oauthStateHash,
  oauthStateKey,
  oauthStateRecordSchema,
} from '#/modules/integration/services/oauth/oauthStateRecord';

export type ExpectedOAuthTarget = { integrationFamily: IntegrationFamily } | { provider: Provider };

const matchesTarget = (actual: OAuthTarget, expected?: ExpectedOAuthTarget): boolean => {
  if (!expected) return true;
  if ('integrationFamily' in expected) {
    return 'integrationFamily' in actual && actual.integrationFamily === expected.integrationFamily;
  }
  return 'provider' in actual && actual.provider === expected.provider;
};

const openOAuthState = (raw: string, hash: string): OAuthStateRecord | null => {
  try {
    return oauthStateRecordSchema.parse(
      integrationSecretsCipher().decrypt(
        sealedIntegrationSecretSchema.parse(JSON.parse(raw)),
        oauthStateAad(hash),
      ),
    );
  } catch {
    return null;
  }
};

export const consumeOauthState = async (
  state: string,
  actorUserId: string,
  expectedTarget?: ExpectedOAuthTarget,
) => {
  const redis = redisClient();
  const hash = oauthStateHash(state);
  const raw = await redis.get(oauthStateKey(hash));
  const record = raw ? openOAuthState(raw, hash) : null;
  if (!record || !matchesTarget(record.target, expectedTarget)) {
    throw makeError({ status: 400, message: 'state_invalid' });
  }
  if (record.actorUserId !== actorUserId) {
    throw makeError({ status: 403, message: 'state_actor_mismatch' });
  }
  if ((await redis.del(oauthStateKey(hash))) !== 1) {
    throw makeError({ status: 400, message: 'state_invalid' });
  }
  return record;
};
