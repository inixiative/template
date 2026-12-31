/**
 * @atlas
 * @kind constant
 * @partOf feature:credentials
 * @uses none
 */
export const CREDENTIAL_RENEWAL_FLOOR_MS = 5 * 60_000;

export const CREDENTIAL_RENEWAL_LEASE_MS = 60_000;

export const CREDENTIAL_RENEWAL_BACKOFF_MS = 60_000;

export const MAX_UNKNOWN_RENEWAL_OUTCOMES = 3;

export const retryableAuthenticationErrors = [
  'provider_authentication_expired',
  'renewal_temporarily_unavailable',
];

export const isRetryableAuthenticationError = (error: string | null) =>
  retryableAuthenticationErrors.includes(error ?? '');
