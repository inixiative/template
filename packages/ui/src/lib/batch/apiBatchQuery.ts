/**
 * @atlas
 * @kind constructor
 * @constructs queryOptions
 * @partOf primitive:ui, primitive:batch
 * @uses primitive:sdk
 */
import { batchQuery } from '@template/sdk';
import type { Client } from '@template/sdk/generated/client';
import { apiQuery } from '@template/ui/lib/apiQuery';

export const apiBatchQuery = <TOptions extends object, TResult>(
  sdkFunction: (options: TOptions & { client: Client }) => Promise<TResult>,
  queryKeyOf: Parameters<typeof batchQuery<TOptions>>[1],
  options: TOptions,
) => {
  return { ...batchQuery(sdkFunction, queryKeyOf, options), queryFn: apiQuery(sdkFunction) };
};
