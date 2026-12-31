/**
 * @atlas
 * @kind test
 * @partOf feature:integrations, feature:credentials
 * @uses infrastructure:prisma, infrastructure:redis
 */

import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import { ApiError } from '@inixiative/api-client';
import { db, flushRedis } from '@template/db';
import {
  cleanupTouchedTables,
  createIntegration,
  createIntegrationFamily,
  createOrganization,
  createUser,
} from '@template/db/test';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import {
  completeIntegrationOauth,
  saveOauthCredential,
  startIntegrationOauth,
} from '#/modules/integration/services/oauth/integrationOauth';

beforeEach(async () => {
  await flushRedis();
});

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe('Generic integration OAuth helper', () => {
  it('verifies PKCE S256, enforces single-use + actor binding, and persists family OAuth credentials', async () => {
    const { entity: actor } = await createUser();
    const { entity: stranger } = await createUser();
    const { entity: org } = await createOrganization();
    const { entity: family } = await createIntegrationFamily({
      ownerModel: 'Organization',
      organizationId: org.id,
      key: 'google',
      name: 'Org Google',
    });

    const redirectUri = 'https://app.example.com/oauth/google/callback';
    const app = { clientId: 'google-client-id', clientSecret: 'google-client-secret' };

    const started = await startIntegrationOauth({
      actorUserId: actor.id,
      owner: { ownerModel: 'Organization', organizationId: org.id, userId: null, spaceId: null },
      target: { integrationFamily: 'google', products: ['drive'] },
      integrationFamilyId: family.id,
      app,
      redirectUri,
      extraParams: { access_type: 'offline', prompt: 'consent', state: 'spoofed-state' },
    });

    const authorizeUrl = new URL(started.authorizationUrl);
    expect(authorizeUrl.origin + authorizeUrl.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    );
    const challenge = authorizeUrl.searchParams.get('code_challenge');
    expect(challenge).toBeTruthy();
    expect(authorizeUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authorizeUrl.searchParams.get('state')).toBe(started.state);
    expect(authorizeUrl.searchParams.get('state')).not.toBe('spoofed-state');

    // Another user cannot consume actor's state (and does not destroy it!).
    await expect(
      completeIntegrationOauth({
        actorUserId: stranger.id,
        code: 'auth-code-1',
        state: started.state,
        app,
        redirectUri,
        expectedTarget: { integrationFamily: 'google' },
        onTokens: async () => 'nope',
      }),
    ).rejects.toThrow('state_actor_mismatch');

    // Wrong expected target is rejected without consuming valid state for the real flow?
    // Check real actor completes cleanly and PKCE verifier hashes to the challenge sent in authorizeUrl!
    let verifiedPkce = false;
    const saved = await completeIntegrationOauth({
      actorUserId: actor.id,
      code: 'auth-code-1',
      state: started.state,
      app,
      redirectUri,
      expectedTarget: { integrationFamily: 'google' },
      send: async (request) => {
        expect(request.url).toBe('https://oauth2.googleapis.com/token');
        const params = new URLSearchParams(await request.text());
        const verifier = params.get('code_verifier') ?? '';
        const computedChallenge = createHash('sha256').update(verifier).digest('base64url');
        verifiedPkce = computedChallenge === challenge;
        return Response.json({
          access_token: 'goog-access-1',
          refresh_token: 'goog-refresh-1',
          expires_in: 3600,
          scope: 'openid email https://www.googleapis.com/auth/drive.readonly',
        });
      },
      onTokens: async ({ tokens }) =>
        await saveOauthCredential({
          resource: { resourceModel: 'IntegrationFamily', resourceId: family.id },
          renewalOwner: { integrationFamily: 'google' },
          name: 'Google grant',
          tokens,
        }),
    });

    expect(verifiedPkce).toBe(true);
    expect(saved.method).toBe('oauth2');
    expect(saved.grantedScopes).toContain('email');
    const decrypted = await decryptCredential(saved);
    expect(decrypted.token).toBe('goog-access-1');
    expect(decrypted.oauth?.refreshToken).toBe('goog-refresh-1');

    // Reconnecting without a new refresh_token preserves the existing oauth2 refresh token.
    const preserved = await saveOauthCredential({
      resource: { resourceModel: 'IntegrationFamily', resourceId: family.id },
      renewalOwner: { integrationFamily: 'google' },
      name: 'Google grant',
      tokens: {
        accessToken: 'goog-access-2',
        refreshToken: null,
        expiresIn: 3600,
        scopes: ['openid', 'email'],
        idToken: null,
      },
    });
    expect(preserved.id).toBe(saved.id);
    expect(preserved.method).toBe('oauth2');
    const preservedDecrypted = await decryptCredential(preserved);
    expect(preservedDecrypted.token).toBe('goog-access-2');
    expect(preservedDecrypted.oauth?.refreshToken).toBe('goog-refresh-1');

    // Replaying the same state is rejected (single-use).
    await expect(
      completeIntegrationOauth({
        actorUserId: actor.id,
        code: 'auth-code-1',
        state: started.state,
        app,
        redirectUri,
        expectedTarget: { integrationFamily: 'google' },
        onTokens: async () => 'replay',
      }),
    ).rejects.toThrow('state_invalid');
  });

  it('supports standalone provider OAuth targets, rotates on reconnect, and rejects Slack ok:false', async () => {
    const { entity: actor } = await createUser();
    const { entity: linear } = await createIntegration({
      ownerModel: 'User',
      userId: actor.id,
      provider: 'linear',
      name: 'Linear',
    });

    const linearOauth = {
      authorizeUrl: 'https://linear.app/oauth/authorize',
      tokenUrl: 'https://api.linear.app/oauth/token',
      scopeSeparator: ',' as const,
    };
    const app = { clientId: 'lin-id', clientSecret: 'lin-secret' };
    const redirectUri = 'https://app.example.com/oauth/linear/callback';

    const firstStart = await startIntegrationOauth({
      actorUserId: actor.id,
      owner: { ownerModel: 'User', userId: actor.id, organizationId: null, spaceId: null },
      target: { provider: 'linear' },
      app,
      redirectUri,
      scopes: ['read'],
      oauth: linearOauth,
    });
    const firstCred = await completeIntegrationOauth({
      actorUserId: actor.id,
      code: 'lin-code-1',
      state: firstStart.state,
      app,
      redirectUri,
      expectedTarget: { provider: 'linear' },
      oauth: linearOauth,
      send: async () =>
        Response.json({
          access_token: 'lin-access-1',
          refresh_token: 'lin-refresh-1',
          expires_in: 7200,
          scope: 'read',
        }),
      onTokens: async ({ tokens }) =>
        await saveOauthCredential({
          resource: { resourceModel: 'Integration', resourceId: linear.id },
          renewalOwner: { provider: 'linear' },
          name: 'Linear OAuth',
          tokens,
        }),
    });
    expect(firstCred.secretVersion).toBe(1);

    // Reconnecting rotates the same credential instead of creating a duplicate.
    const secondStart = await startIntegrationOauth({
      actorUserId: actor.id,
      owner: { ownerModel: 'User', userId: actor.id, organizationId: null, spaceId: null },
      target: { provider: 'linear' },
      app,
      redirectUri,
      scopes: ['read'],
      oauth: linearOauth,
    });
    const rotated = await completeIntegrationOauth({
      actorUserId: actor.id,
      code: 'lin-code-2',
      state: secondStart.state,
      app,
      redirectUri,
      expectedTarget: { provider: 'linear' },
      oauth: linearOauth,
      send: async () =>
        Response.json({
          access_token: 'lin-access-2',
          refresh_token: 'lin-refresh-2',
          expires_in: 7200,
          scope: 'read',
        }),
      onTokens: async ({ tokens }) =>
        await saveOauthCredential({
          resource: { resourceModel: 'Integration', resourceId: linear.id },
          renewalOwner: { provider: 'linear' },
          name: 'Linear OAuth',
          tokens,
        }),
    });
    expect(rotated.id).toBe(firstCred.id);
    expect(rotated.secretVersion).toBe(2);

    // Slack { ok: false } is rejected as code_exchange_failed.
    const slackOauth = {
      authorizeUrl: 'https://slack.com/oauth/v2/authorize',
      tokenUrl: 'https://slack.com/api/oauth.v2.access',
      scopeSeparator: ',' as const,
    };
    const slackStart = await startIntegrationOauth({
      actorUserId: actor.id,
      owner: { ownerModel: 'User', userId: actor.id, organizationId: null, spaceId: null },
      target: { provider: 'slack' },
      app: { clientId: 'sl-id' },
      redirectUri: 'https://app.example.com/oauth/slack/callback',
      oauth: slackOauth,
    });
    await expect(
      completeIntegrationOauth({
        actorUserId: actor.id,
        code: 'bad',
        state: slackStart.state,
        app: { clientId: 'sl-id', clientSecret: 'sl-sec' },
        redirectUri: 'https://app.example.com/oauth/slack/callback',
        expectedTarget: { provider: 'slack' },
        oauth: slackOauth,
        send: async () => Response.json({ ok: false, error: 'invalid_code' }),
        onTokens: async () => 'nope',
      }),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
