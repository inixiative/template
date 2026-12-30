/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';

export const twoFactorQueryOptions = apiQueryOptions(sdk.me.twoFactor);
