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
import type { SdkQueryOperation } from '@template/ui/lib/sdkTypes';
import { staticQueryOptions } from '@template/ui/lib/staticQueryOptions';

export const apiBatchQuery = <TOp extends SdkQueryOperation>(
  op: TOp,
  ...args: undefined extends Parameters<TOp['fn']>[0]
    ? [options?: Parameters<TOp['fn']>[0]]
    : [options: Parameters<TOp['fn']>[0]]
) => {
  return {
    ...batchQuery(
      op.fn as unknown as (options: object & { client: Client }) => unknown,
      (args[0] ?? {}) as object,
    ),
    queryFn: apiQuery(op),
    ...staticQueryOptions(op),
  };
};
