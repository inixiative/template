/**
 * @atlas
 * @kind test
 * @partOf feature:integrations, feature:credentials
 * @uses infrastructure:prisma, infrastructure:redis
 */
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { buildOauthAuthorizeUrl } from '@inixiative/integrations/credentials/buildOauthAuthorizeUrl';
import { exchangeOauthCode } from '@inixiative/integrations/credentials/exchangeOauthCode';
import { db, flushRedis } from '@template/db';
import {
  cleanupTouchedTables,
  createCredential,
  createIntegration,
  createUser,
} from '@template/db/test';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { renewCredential } from '#/lib/credentials/renewCredential';
import { saveCredential } from '#/lib/credentials/saveCredential';
import {
  consumeOauthState,
  issueOauthState,
} from '#/modules/integration/services/oauth/oauthState';
import { saveOauthCredential } from '#/modules/integration/services/oauth/saveOauthCredential';

const app = { clientId: 'lin-id', clientSecret: 'lin-secret' };
const redirectUri = 'https://app.example.com/oauth/linear/callback';
const provider = 'linear' as const;

const tokenAnswer = (step: number, refreshToken?: string) => async () =>
  Response.json({
    access_token: `access-${step}`,
    refresh_token: refreshToken,
    expires_in: 3600,
    scope: 'read',
    token_type: 'Bearer',
  });

beforeEach(async () => {
  await flushRedis();
});

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe('OAuth sign-in', () => {
  it('signs in, renews, and reconnects on the same credential', async () => {
    const { entity: user } = await createUser();
    const { entity: linear } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider,
      name: 'Linear',
    });
    const saveAnswer = async (send: () => Promise<Response>, codeVerifier?: string) =>
      saveOauthCredential({
        resourceModel: 'Integration',
        resourceId: linear.id,
        name: 'Linear',
        app,
        tokens: await exchangeOauthCode(
          { app, send },
          { provider, code: 'code', codeVerifier, redirectUri },
        ),
      });

    const { state, codeChallenge } = await issueOauthState(user.id, { integrationId: linear.id });
    const url = new URL(
      buildOauthAuthorizeUrl({
        provider,
        clientId: app.clientId,
        redirectUri,
        state,
        codeChallenge,
      }),
    );
    expect(url.searchParams.get('state')).toBe(state);

    const consent = await consumeOauthState<{ integrationId: string }>(user.id, state);
    expect(consent.integrationId).toBe(linear.id);
    const signedIn = await saveAnswer(tokenAnswer(1, 'refresh-1'), consent.codeVerifier);
    expect(signedIn.authenticationStatus).toBe('connected');

    const renewed = await renewCredential(signedIn, tokenAnswer(2, 'refresh-2'));
    expect(renewed.authenticationStatus).toBe('connected');
    expect((await decryptCredential(renewed)).token).toBe('access-2');

    const reconnected = await saveAnswer(tokenAnswer(3));
    expect(reconnected.id).toBe(signedIn.id);
    expect(reconnected.authenticationStatus).toBe('connected');
    const { token, oauth } = await decryptCredential(reconnected);
    expect([token, oauth?.refreshToken]).toEqual(['access-3', 'refresh-2']);
  });

  it('does not overwrite an apiKey credential and tolerates an empty existing OAuth row', async () => {
    const { entity: user } = await createUser();
    const { entity: linear } = await createIntegration({
      ownerModel: 'User',
      userId: user.id,
      provider,
      name: 'Linear',
    });
    const apiKey = await saveCredential({
      resourceModel: 'Integration',
      resourceId: linear.id,
      name: 'Linear API key',
      method: 'apiKey',
      secret: { token: 'lin_api_key' },
    });

    const tokens = await exchangeOauthCode(
      { app, send: tokenAnswer(1) },
      { provider, code: 'code', redirectUri },
    );
    const saved = await saveOauthCredential({
      resourceModel: 'Integration',
      resourceId: linear.id,
      name: 'Linear OAuth',
      app,
      tokens,
    });
    expect(saved.id).not.toBe(apiKey.id);
    expect((await db.credential.findUniqueOrThrow({ where: { id: apiKey.id } })).method).toBe(
      'apiKey',
    );

    const { entity: emptyOauth } = await createCredential(
      {
        resourceModel: 'Integration',
        resourceId: linear.id,
        resourceIntegrationId: linear.id,
        method: 'oauth2',
        encryptedSecrets: null,
        encryptedSecretsKeyVersion: null,
      },
      { integration: linear },
    );
    const filled = await saveOauthCredential({
      resourceModel: 'Integration',
      resourceId: linear.id,
      name: 'Linear OAuth',
      app,
      tokens,
    });
    expect(filled.id).toBe(emptyOauth.id);
    expect((await decryptCredential(filled)).token).toBe('access-1');
  });

  it('accepts a state once, and only from the person who started', async () => {
    const { entity: user } = await createUser();
    const { entity: stranger } = await createUser();
    const { state } = await issueOauthState(user.id, {});

    await expect(consumeOauthState(stranger.id, state)).rejects.toThrow('state_invalid');
    await consumeOauthState(user.id, state);
    await expect(consumeOauthState(user.id, state)).rejects.toThrow('state_invalid');
  });
});
