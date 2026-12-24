/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { queryOptions } from '@tanstack/react-query';
import { meTwoFactor, meTwoFactorQueryKey } from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';

export const twoFactorQueryOptions = queryOptions({
  queryKey: meTwoFactorQueryKey(),
  queryFn: apiQuery((opts: Parameters<typeof meTwoFactor>[0]) => meTwoFactor(opts)),
});
