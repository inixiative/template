/**
 * @atlas
 * @kind constructor
 * @constructs queryOptions
 * @partOf primitive:ui
 * @uses none
 */
import type { QueryFunctionContext } from '@tanstack/react-query';
import { apiQuery } from '@template/ui/lib/apiQuery';
import type { SdkQueryOperation } from '@template/ui/lib/sdkTypes';
import { staticQueryOptions } from '@template/ui/lib/staticQueryOptions';

export type QuerySlot<TData = unknown> = {
  queryKey: readonly unknown[];
  queryFn: (context: QueryFunctionContext) => Promise<TData>;
};

export const apiQueryOptions = <TOp extends SdkQueryOperation>(
  op: TOp,
  ...args: undefined extends Parameters<TOp['queryKey']>[0]
    ? [options?: Parameters<TOp['queryKey']>[0]]
    : [options: Parameters<TOp['queryKey']>[0]]
) => ({
  queryKey: (op.queryKey as unknown as (opts?: unknown) => ReturnType<TOp['queryKey']>)(args[0]),
  queryFn: apiQuery(op),
  ...staticQueryOptions(op),
});
