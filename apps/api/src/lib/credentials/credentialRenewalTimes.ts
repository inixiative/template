/**
 * @atlas
 * @kind constant
 * @partOf feature:credentials
 * @uses primitive:caching
 */

import { providerExchangeTimeoutMs } from '@inixiative/integrations/credentials/providerExchangeTimeoutMs';
import {
  MIN_ROLLING_CACHE_INTERVAL_SECONDS,
  ROLLING_CACHE_LEAF_ATTEMPTS,
  ROLLING_CACHE_LEAF_BACKOFF_SECONDS,
  ROLLING_CACHE_TICK_SECONDS,
} from '@template/db';

export const CREDENTIAL_RENEWAL_FLOOR_MS = 5 * 60_000;

export const CREDENTIAL_RENEWAL_LEASE_MS = 60_000;

export const CREDENTIAL_RENEWAL_BACKOFF_MS = 60_000;

export const CREDENTIAL_RENEWAL_INTERVAL_SECONDS = MIN_ROLLING_CACHE_INTERVAL_SECONDS;

export const CREDENTIAL_RENEWAL_TIMEOUT_SECONDS = (2 * providerExchangeTimeoutMs) / 1000;

export const CREDENTIAL_RENEWAL_MARGIN_SECONDS = 30;

export const CREDENTIAL_RENEWAL_SPREAD_SECONDS =
  CREDENTIAL_RENEWAL_INTERVAL_SECONDS -
  ROLLING_CACHE_TICK_SECONDS -
  ROLLING_CACHE_LEAF_ATTEMPTS * CREDENTIAL_RENEWAL_TIMEOUT_SECONDS -
  ROLLING_CACHE_LEAF_BACKOFF_SECONDS -
  CREDENTIAL_RENEWAL_MARGIN_SECONDS;

export const CREDENTIAL_RENEWAL_WINDOW_MS =
  CREDENTIAL_RENEWAL_FLOOR_MS +
  (CREDENTIAL_RENEWAL_INTERVAL_SECONDS +
    ROLLING_CACHE_TICK_SECONDS +
    CREDENTIAL_RENEWAL_SPREAD_SECONDS) *
    1000;

export const MAX_UNKNOWN_RENEWAL_OUTCOMES = 3;

export const retryableAuthenticationErrors = [
  'provider_authentication_expired',
  'renewal_temporarily_unavailable',
];

export const isRetryableAuthenticationError = (error: string | null) =>
  retryableAuthenticationErrors.includes(error ?? '');
