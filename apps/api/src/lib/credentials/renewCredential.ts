/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma, primitive:authz
 */
import { z } from '@hono/zod-openapi';
import { ApiError, type ApiSend } from '@inixiative/api-client';
import { refreshTokenRotates } from '@inixiative/integrations/catalog/refreshTokenRotates';
import {
  isRenewableMethod,
  type OAuthClient,
  type SigningClient,
} from '@inixiative/integrations/contracts';
import { refreshProviderCredential } from '@inixiative/integrations/credentials/refreshProviderCredential';
import { db } from '@template/db';
import { encryptField } from '@template/db/lib/encryption/fieldEncryption';
import type { Permix } from '@template/permissions/client';
import {
  CREDENTIAL_RENEWAL_BACKOFF_MS,
  CREDENTIAL_RENEWAL_FLOOR_MS,
  CREDENTIAL_RENEWAL_LEASE_MS,
  isRetryableAuthenticationError,
  MAX_UNKNOWN_RENEWAL_OUTCOMES,
} from '#/lib/credentials/credentialRenewalTimes';
import { isBeingRenewed } from '#/lib/credentials/credentialUsability';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import {
  fetchCredentialResource,
  type LoadedCredentialResource,
} from '#/lib/credentials/fetchCredentialResource';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { ownerIsActive } from '#/lib/prisma/ownerIsActive';
import { claimRefreshToken } from '#/modules/credential/services/claimRefreshToken';

export type RenewCredentialOptions = {
  manual?: boolean;
  force?: boolean;
  expectedVersion?: number;
  permix?: Permix;
  resolveApp?: (
    resource: LoadedCredentialResource,
  ) => Promise<OAuthClient | SigningClient | undefined>;
  send?: ApiSend;
};

export const renewCredential = async (
  credentialId: string,
  options: RenewCredentialOptions = {},
) => {
  if (db.isInTxn()) throw new ApiError('Renew authentication outside a batch transaction', 400);
  const selected = await db.credential.findUnique({ where: { id: credentialId } });
  if (!selected) throw new ApiError('credential_unavailable', 409);
  const lock = () => db.findForUpdate(selected.resourceModel, { id: selected.resourceId });

  const lease = await db.txn(async () => {
    await lock();
    const credential = await db.credential.findUnique({ where: { id: credentialId } });
    if (!credential) throw new ApiError('credential_unavailable', 409);
    if (options.manual) {
      if (!options.permix) throw new ApiError('manager_session_required', 403);
      await validateRecordPermission(options.permix, 'credential', credential, 'manage');
    }
    const resource = await fetchCredentialResource(credential);
    const now = await db.now();
    if (!(await ownerIsActive(resource.model, resource.row)))
      throw new ApiError('integration_owner_unavailable', 403);
    if (!resource.enabled) throw new ApiError('credential_unavailable', 409);
    if (!isRenewableMethod(credential.method) || !resource.renewalOwner)
      throw new ApiError('renewal_unsupported', 409);
    if (
      options.expectedVersion !== undefined &&
      options.expectedVersion !== credential.secretVersion
    )
      return { credential };
    if (!options.manual && !resource.autoRenew)
      throw new ApiError('automatic_renewal_disabled', 409);
    if (isBeingRenewed(credential, now)) throw new ApiError('renewal_in_progress', 409);
    if (credential.renewalId && refreshTokenRotates(resource.renewalOwner)) {
      await db.credential.update({
        where: { id: credential.id },
        data: {
          renewalId: null,
          renewalLeaseExpiresAt: null,
          authenticationStatus: 'needsAuthentication',
          authenticationError: 'renewal_outcome_unknown',
        },
      });
      return { error: new ApiError('renewal_outcome_unknown', 409) };
    }
    if (
      credential.authenticationStatus === 'needsAuthentication' &&
      !isRetryableAuthenticationError(credential.authenticationError)
    )
      throw new ApiError('authentication_required', 409);
    if (!options.manual && credential.renewalRetryAt && credential.renewalRetryAt > now)
      throw new ApiError('renewal_backoff', 503);
    if (
      !options.force &&
      !isRetryableAuthenticationError(credential.authenticationError) &&
      (!credential.expiresAt ||
        credential.expiresAt.getTime() > now.getTime() + CREDENTIAL_RENEWAL_FLOOR_MS)
    )
      return { credential };
    const secret = await decryptCredential(credential);
    if (!secret.oauth && !secret.clientCredentials) throw new ApiError('renewal_unsupported', 409);
    const app = options.resolveApp ? await options.resolveApp(resource) : undefined;
    if (secret.oauth)
      await claimRefreshToken(credential.id, resource.renewalOwner, secret.oauth.refreshToken);
    const renewalId = Bun.randomUUIDv7();
    await db.credential.update({
      where: { id: credential.id },
      data: {
        renewalId,
        renewalLeaseExpiresAt: new Date(now.getTime() + CREDENTIAL_RENEWAL_LEASE_MS),
        lastRenewalAt: now,
      },
    });
    return { renewalId, credential, secret, app, renewalOwner: resource.renewalOwner, now };
  });
  if ('error' in lease) throw lease.error;
  if (!lease.renewalId || !lease.secret || !lease.now || !lease.renewalOwner)
    return lease.credential;

  try {
    const refreshed = await refreshProviderCredential(
      { app: lease.app, send: options.send ?? fetch },
      { ...lease.renewalOwner, secret: lease.secret },
    );
    const scopes = z.object({ scopes: z.array(z.string()) }).safeParse(refreshed);
    const encrypted = await encryptField('credential', 'secrets', {
      id: credentialId,
      resourceId: selected.resourceId,
      secrets: refreshed.secret,
    });
    return await db.txn(async () => {
      await lock();
      const current = await db.credential.findUnique({ where: { id: credentialId } });
      if (
        !current ||
        current.renewalId !== lease.renewalId ||
        current.secretVersion !== lease.credential.secretVersion
      )
        throw new ApiError('credential_changed_during_renewal', 409);
      if (refreshed.secret.oauth)
        await claimRefreshToken(
          credentialId,
          lease.renewalOwner,
          refreshed.secret.oauth.refreshToken,
        );
      return await db.credential.update({
        where: { id: credentialId },
        data: {
          ...encrypted,
          ...(scopes.success ? { grantedScopes: scopes.data.scopes } : {}),
          secretVersion: { increment: 1 },
          expiresAt:
            refreshed.expiresIn === null
              ? null
              : new Date(lease.now.getTime() + refreshed.expiresIn * 1000),
          authenticationStatus: 'unverified',
          authenticationError: null,
          renewalRetryAt: null,
          renewalId: null,
          renewalLeaseExpiresAt: null,
          unknownRenewalOutcomes: 0,
        },
      });
    });
  } catch (error) {
    const failure =
      error instanceof ApiError ? error : new ApiError('renewal_outcome_unknown', 409);
    const unknown = failure.code === 'renewal_outcome_unknown';
    const retriesUnknown =
      unknown &&
      !refreshTokenRotates(lease.renewalOwner) &&
      lease.credential.unknownRenewalOutcomes + 1 < MAX_UNKNOWN_RENEWAL_OUTCOMES;
    const known = retriesUnknown ? new ApiError('renewal_temporarily_unavailable', 503) : failure;
    await db.txn(async () => {
      await lock();
      const now = await db.now();
      await db.credential.updateManyAndReturn({
        where: {
          id: credentialId,
          renewalId: lease.renewalId,
          secretVersion: lease.credential.secretVersion,
        },
        data: {
          renewalId: null,
          renewalLeaseExpiresAt: null,
          authenticationError: known.code,
          unknownRenewalOutcomes: unknown ? { increment: 1 } : 0,
          ...(known.code === 'renewal_temporarily_unavailable'
            ? { renewalRetryAt: new Date(now.getTime() + CREDENTIAL_RENEWAL_BACKOFF_MS) }
            : { authenticationStatus: 'needsAuthentication', renewalRetryAt: null }),
        },
      });
    });
    throw known;
  }
};
