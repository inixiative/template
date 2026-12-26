/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui, primitive:batch
 * @uses primitive:sdk
 */
import { type BatchExecuteResponse, type BatchSubrequest, batchExecute } from '@template/sdk';
import { batchLimits } from '@template/shared/utils/batchLimits';
import { fetchStoredTokenAndClearIfExpired } from '@template/ui/lib/auth/token';
import { parseRetryAfterMs } from '@template/ui/lib/batch/parseRetryAfterMs';
import {
  makeAuthenticatedApiFetch,
  type RequestOptionsFor,
} from '@template/ui/lib/makeAuthenticatedApiFetch';
import { useAppStore } from '@template/ui/store';
import { chunk } from 'es-toolkit';

export type BatchEntryResponse = BatchExecuteResponse['data']['batch'][number][number] & {
  groupedRateLimit?: true;
};

type BatchExecuteHttpResult = {
  data?: BatchExecuteResponse['data'];
  error?: unknown;
  response?: Response;
};

type BatchFetchOptions = {
  signal?: AbortSignal;
};

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

type BatchExecuteArgs = Parameters<typeof batchExecute>[0];

type BatchAuthSnapshot = {
  token: string | null;
  spoofUserEmail: string | null;
};

const executeBatchChunk = async (
  requests: readonly BatchSubrequest[],
  auth: BatchAuthSnapshot,
  signal?: AbortSignal,
): Promise<BatchExecuteHttpResult> => {
  const fetcher = makeAuthenticatedApiFetch<
    Awaited<ReturnType<typeof batchExecute>>,
    BatchExecuteArgs
  >(
    batchExecute as (
      opts: RequestOptionsFor<BatchExecuteArgs>,
    ) => Promise<Awaited<ReturnType<typeof batchExecute>>>,
    {
      token: auth.token,
      spoofUserEmail: auth.spoofUserEmail,
      throwOnError: false,
    },
  );
  return (await fetcher({
    body: {
      strategy: 'allowFailures',
      requests: [requests.map(({ path, headers }) => ({ method: 'GET' as const, path, headers }))],
    },
    ...(signal ? { signal } : {}),
  })) as unknown as BatchExecuteHttpResult;
};

const hasUsefulErrorBody = (error: unknown): boolean => {
  if (!error) return false;
  if (typeof error === 'object') return Object.keys(error).length > 0;
  return true;
};

const fetchOneBatch = async (
  requests: readonly BatchSubrequest[],
  signal?: AbortSignal,
): Promise<readonly (BatchEntryResponse | undefined)[]> => {
  // why: snapshot auth before attempt 1 so a delayed retry never sends prior-session paths under new credentials
  const auth: BatchAuthSnapshot = {
    token: fetchStoredTokenAndClearIfExpired(),
    spoofUserEmail: useAppStore.getState().auth.spoofUserEmail,
  };
  const isSameSession = () =>
    fetchStoredTokenAndClearIfExpired() === auth.token &&
    useAppStore.getState().auth.spoofUserEmail === auth.spoofUserEmail;

  const runOnce = (retrySignal?: AbortSignal) =>
    executeBatchChunk(requests, auth, retrySignal).catch(() => undefined);

  let result = await runOnce();
  if (result?.response?.status === 429) {
    await sleep(parseRetryAfterMs(result.response.headers.get('retry-after')), signal);
    if (signal?.aborted || !isSameSession()) return requests.map(() => undefined);
    result = await runOnce(signal);
    if (result?.response?.status === 429) {
      const body = hasUsefulErrorBody(result.error)
        ? result.error
        : { message: 'Rate limit exceeded' };
      return requests.map(() => ({ status: 429, body, groupedRateLimit: true }));
    }
  }

  const answers = result?.data?.batch?.[0];
  return requests.map((_request, index) => answers?.[index]);
};

export const fetchBatchResults = async (
  requests: readonly BatchSubrequest[],
  options?: BatchFetchOptions,
): Promise<(BatchEntryResponse | undefined)[]> => {
  const rounds = await Promise.all(
    chunk(requests, batchLimits.requestsPerRound).map((batch) =>
      fetchOneBatch(batch, options?.signal),
    ),
  );
  return rounds.flat();
};
