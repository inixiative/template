/**
 * @atlas
 * @kind utils
 * @partOf feature:credentials
 * @uses none
 */
import { ApiError } from '@inixiative/api-client';
import { isRenewableMethod } from '@inixiative/integrations/contracts';
import type { Credential, Integration } from '@template/db/generated/client/client';
import {
  CREDENTIAL_RENEWAL_FLOOR_MS,
  isRetryableAuthenticationError,
} from '#/lib/credentials/credentialRenewalTimes';

export const credentialWantsRenewal = (
  credential: Pick<Credential, 'method' | 'expiresAt' | 'authenticationError'>,
  autoRenew: boolean,
  now: Date,
): boolean =>
  autoRenew &&
  isRenewableMethod(credential.method) &&
  (Boolean(
    credential.expiresAt &&
      credential.expiresAt.getTime() <= now.getTime() + CREDENTIAL_RENEWAL_FLOOR_MS,
  ) ||
    isRetryableAuthenticationError(credential.authenticationError));

/** A renewal whose server died leaves its id behind, and is over once its lease is. */
export const isBeingRenewed = (
  { renewalId, renewalLeaseExpiresAt }: Pick<Credential, 'renewalId' | 'renewalLeaseExpiresAt'>,
  now: Date,
): boolean => Boolean(renewalId && renewalLeaseExpiresAt && renewalLeaseExpiresAt > now);

export const isUsableCredential = (
  { authenticationStatus, expiresAt }: Pick<Credential, 'authenticationStatus' | 'expiresAt'>,
  now: Date,
): boolean => authenticationStatus !== 'needsAuthentication' && (!expiresAt || expiresAt > now);

export const refuseUnusableCredential = (
  credential: Pick<Credential, 'authenticationStatus' | 'expiresAt'>,
  integration: Pick<Integration, 'enabled'>,
  checkedAt: Date,
): void => {
  if (!integration.enabled) throw new ApiError('credential_unavailable', 409);
  if (!isUsableCredential(credential, checkedAt))
    throw new ApiError('authentication_required', 409);
};
