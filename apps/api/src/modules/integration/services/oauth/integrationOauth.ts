/**
 * @atlas
 * @kind service
 * @partOf feature:integrations, feature:credentials
 * @uses infrastructure:prisma, infrastructure:redis
 */
import { ApiError, type ApiSend } from '@inixiative/api-client';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { integrationFamilyDefinition } from '@inixiative/integrations/catalog/integrationFamilyDefinition';
import type { CredentialSecret, OAuthClient } from '@inixiative/integrations/contracts';
import { exchangeOauthCode } from '@inixiative/integrations/credentials/exchangeOauthCode';
import { providerExchangeTimeoutMs } from '@inixiative/integrations/credentials/providerExchangeTimeoutMs';
import type { RenewalOwner } from '@inixiative/integrations/credentials/renewalOwner';
import { requestOauthToken } from '@inixiative/integrations/credentials/requestOauthToken';
import { db } from '@template/db';
import { z } from 'zod';
import {
  type CredentialResource,
  credentialResourceColumns,
} from '#/lib/credentials/credentialResourceColumns';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { makeError } from '#/lib/errors';
import { claimRefreshToken } from '#/modules/credential/services/claimRefreshToken';
import { createCredential } from '#/modules/credential/services/createCredential';
import { replaceCredentialSecret } from '#/modules/credential/services/replaceCredentialSecret';
import {
  consumeOauthState,
  type ExpectedOAuthTarget,
} from '#/modules/integration/services/oauth/consumeOauthState';
import { issueOauthState } from '#/modules/integration/services/oauth/issueOauthState';
import type {
  OAuthStateRecord,
  OAuthTarget,
} from '#/modules/integration/services/oauth/oauthStateRecord';

export type OAuthEndpointOverride = {
  authorizeUrl: string;
  tokenUrl: string;
  scopeSeparator?: ' ' | ',';
};

export type ExchangedOauthTokens = {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number | null;
  scopes: string[];
  idToken: string | null;
};

const tokenResponseSchema = z.object({
  access_token: z.string().min(1).max(16000),
  expires_in: z.number().int().positive().max(31536000).optional(),
  refresh_token: z.string().min(1).max(16000).optional(),
  scope: z.string().default(''),
  id_token: z.string().min(1).optional(),
});

const normalizeExchangeError = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'provider_unreachable' || error.code === 'provider_timeout')
    ? new ApiError(error.code, 502)
    : new ApiError('code_exchange_failed', 502);

const resolveAuthorizeEndpoint = (target: OAuthTarget, oauth?: OAuthEndpointOverride) => {
  if (oauth) return oauth;
  if ('integrationFamily' in target) {
    const familyOauth = integrationFamilyDefinition(target.integrationFamily)?.oauth;
    if (familyOauth) return familyOauth;
  }
  throw makeError({
    status: 400,
    message: 'OAuth endpoints are not configured for this integration target',
  });
};

export const startIntegrationOauth = async (input: {
  actorUserId: string;
  owner: OAuthStateRecord['owner'];
  target: OAuthTarget;
  app: Pick<OAuthClient, 'clientId'>;
  redirectUri: string;
  integrationFamilyId?: string;
  scopes?: readonly string[];
  extraParams?: Record<string, string | undefined>;
  oauth?: OAuthEndpointOverride;
}) => {
  const endpoint = resolveAuthorizeEndpoint(input.target, input.oauth);
  const { state, codeChallenge } = await issueOauthState({
    actorUserId: input.actorUserId,
    owner: input.owner,
    target: input.target,
    integrationFamilyId: input.integrationFamilyId,
  });

  const defaultScopes =
    'integrationFamily' in input.target
      ? input.target.products.flatMap((product) => findProvider(product)?.oauthScopes ?? [])
      : (findProvider(input.target.provider)?.oauthScopes ?? []);
  const scopes = [...new Set(input.scopes ?? defaultScopes)].filter(Boolean);

  const url = new URL(endpoint.authorizeUrl);
  // Apply extraParams before core OAuth/PKCE parameters so caller extras cannot overwrite state or challenge.
  for (const [key, value] of Object.entries(input.extraParams ?? {})) {
    if (value !== undefined) url.searchParams.set(key, value);
  }
  url.searchParams.set('client_id', input.app.clientId);
  url.searchParams.set('redirect_uri', input.redirectUri);
  url.searchParams.set('response_type', 'code');
  if (scopes.length > 0) {
    const separator = 'scopeSeparator' in endpoint ? (endpoint.scopeSeparator ?? ' ') : ' ';
    url.searchParams.set('scope', scopes.join(separator));
  }
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return { authorizationUrl: url.toString(), state };
};

const exchangeTargetCode = async (input: {
  target: OAuthTarget;
  app: OAuthClient;
  code: string;
  codeVerifier: string;
  redirectUri: string;
  oauth?: OAuthEndpointOverride;
  send?: ApiSend;
}): Promise<ExchangedOauthTokens> => {
  if ('integrationFamily' in input.target && !input.oauth) {
    return await exchangeOauthCode(
      { app: input.app, send: input.send },
      {
        integrationFamily: input.target.integrationFamily,
        code: input.code,
        codeVerifier: input.codeVerifier,
        redirectUri: input.redirectUri,
      },
    );
  }
  const endpoint = resolveAuthorizeEndpoint(input.target, input.oauth);
  const answer = await requestOauthToken(
    { baseUrl: endpoint.tokenUrl, send: input.send },
    {
      encoding: 'form',
      fields: {
        grant_type: 'authorization_code',
        code: input.code,
        client_id: input.app.clientId,
        client_secret: input.app.clientSecret,
        redirect_uri: input.redirectUri,
        code_verifier: input.codeVerifier,
      },
    },
    { timeoutMs: providerExchangeTimeoutMs },
  ).catch((error: unknown) => {
    throw normalizeExchangeError(error);
  });
  if ('provider' in input.target && input.target.provider === 'slack' && answer.ok !== true) {
    throw new ApiError('code_exchange_failed', 502);
  }
  const parsed = tokenResponseSchema.safeParse(answer);
  if (!parsed.success) throw new ApiError('code_exchange_failed', 502);
  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token ?? null,
    expiresIn: parsed.data.expires_in ?? null,
    scopes: parsed.data.scope.split(/[ ,]/).filter(Boolean),
    idToken: parsed.data.id_token ?? null,
  };
};

export const completeIntegrationOauth = async <TResult>(input: {
  actorUserId: string;
  code: string;
  state: string;
  app: OAuthClient;
  redirectUri: string;
  expectedTarget?: ExpectedOAuthTarget;
  oauth?: OAuthEndpointOverride;
  send?: ApiSend;
  onTokens: (ctx: { consent: OAuthStateRecord; tokens: ExchangedOauthTokens }) => Promise<TResult>;
}): Promise<TResult> => {
  const consent = await consumeOauthState(input.state, input.actorUserId, input.expectedTarget);
  const tokens = await exchangeTargetCode({
    target: consent.target,
    app: input.app,
    code: input.code,
    codeVerifier: consent.codeVerifier,
    redirectUri: input.redirectUri,
    oauth: input.oauth,
    send: input.send,
  });
  return await input.onTokens({ consent, tokens });
};

export const saveOauthCredential = async (input: {
  resource: CredentialResource;
  renewalOwner: RenewalOwner;
  name: string;
  tokens: ExchangedOauthTokens;
}) =>
  await db.txn(async () => {
    const [parent] = await db.findForUpdate(input.resource.resourceModel, {
      id: input.resource.resourceId,
    });
    if (!parent) {
      throw makeError({ status: 404, message: `${input.resource.resourceModel} not found` });
    }
    const existing = await db.credential.findFirst({
      where: credentialResourceColumns(input.resource),
      orderBy: { id: 'desc' },
    });
    const now = await db.now();
    const expiresAt =
      input.tokens.expiresIn === null
        ? null
        : new Date(now.getTime() + input.tokens.expiresIn * 1000);
    const preservedRefreshToken =
      input.tokens.refreshToken ??
      (existing && existing.authenticationStatus !== 'needsAuthentication'
        ? ((await decryptCredential(existing)).oauth?.refreshToken ?? null)
        : null);
    const method = preservedRefreshToken ? 'oauth2' : 'bearer';
    const secret: CredentialSecret = {
      token: input.tokens.accessToken,
      ...(preservedRefreshToken
        ? {
            oauth: {
              refreshToken: preservedRefreshToken,
              ...(input.tokens.idToken ? { idToken: input.tokens.idToken } : {}),
            },
          }
        : {}),
    };
    const credential = existing
      ? await replaceCredentialSecret(existing, secret, expiresAt, {
          method,
          grantedScopes: input.tokens.scopes,
        })
      : await createCredential({
          resource: input.resource,
          name: input.name,
          method,
          grantedScopes: input.tokens.scopes,
          secret,
          expiresAt,
        });
    if (preservedRefreshToken) {
      await claimRefreshToken(credential.id, input.renewalOwner, preservedRefreshToken);
    }
    return credential;
  });
