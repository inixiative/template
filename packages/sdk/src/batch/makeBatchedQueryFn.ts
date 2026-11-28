/**
 * @atlas
 * @kind utils
 * @partOf primitive:sdk
 * @uses none
 */
import { hashKey, type QueryClient, type QueryFunctionContext } from '@tanstack/react-query';
import { inFlightBatchQueriesOf } from '@template/sdk/batch/inFlightBatchQueriesOf';

export const makeBatchedQueryFn =
  <TData>(queryClient: QueryClient, fallback: (context: QueryFunctionContext) => Promise<TData>) =>
  async (context: QueryFunctionContext): Promise<TData> => {
    const inFlight = inFlightBatchQueriesOf(queryClient).get(hashKey(context.queryKey));
    if (!inFlight) return fallback(context);
    await inFlight;
    return queryClient.getQueryData<TData>(context.queryKey) ?? fallback(context);
  };
