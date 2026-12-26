/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui, primitive:batch
 * @uses primitive:sdk
 */
import { type BatchExecuteResponse, type BatchSubrequest, batchExecute } from '@template/sdk';
import { batchLimits } from '@template/shared/utils/batchLimits';
import {
  makeAuthenticatedApiFetch,
  type RequestOptionsFor,
} from '@template/ui/lib/makeAuthenticatedApiFetch';
import { useAppStore } from '@template/ui/store';
import { chunk } from 'es-toolkit';

export type BatchEntryResponse = BatchExecuteResponse['data']['batch'][number][number];

type BatchExecuteHttpResult = {
  data?: BatchExecuteResponse['data'];
  error?: unknown;
  response?: Response;
};

// Matches apiRateLimit's 1-second window when a 429 omits or sends an unparseable Retry-After.
const DEFAULT_RETRY_AFTER_MS = 1_000;

export const parseRetryAfterMs = (header: string | null): number => {
  if (!header) return DEFAULT_RETRY_AFTER_MS;
  const trimmed = header.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed) * 1_000);
  const targetMs = Date.parse(trimmed);
  if (!Number.isNaN(targetMs)) return Math.max(0, targetMs - Date.now());
  return DEFAULT_RETRY_AFTER_MS;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type BatchExecuteArgs = Parameters<typeof batchExecute>[0];

const executeBatchChunk = async (
  requests: readonly BatchSubrequest[],
): Promise<BatchExecuteHttpResult> => {
  const { auth } = useAppStore.getState();
  const fetcher = makeAuthenticatedApiFetch<
    Awaited<ReturnType<typeof batchExecute>>,
    BatchExecuteArgs
  >(
    batchExecute as (
      opts: RequestOptionsFor<BatchExecuteArgs>,
    ) => Promise<Awaited<ReturnType<typeof batchExecute>>>,
    {
      spoofUserEmail: auth.spoofUserEmail,
      throwOnError: false,
    },
  );
  return (await fetcher({
    body: {
      strategy: 'allowFailures',
      requests: [requests.map(({ path, headers }) => ({ method: 'GET' as const, path, headers }))],
    },
  })) as unknown as BatchExecuteHttpResult;
};

const fetchOneBatch = async (
  requests: readonly BatchSubrequest[],
): Promise<readonly (BatchEntryResponse | undefined)[]> => {
  const runOnce = async () => executeBatchChunk(requests).catch(() => undefined);

  let result = await runOnce();
  if (result?.response?.status === 429) {
    await sleep(parseRetryAfterMs(result.response.headers.get('retry-after')));
    result = await runOnce();
    if (result?.response?.status === 429) {
      const body = result.error ?? { message: 'Rate limit exceeded' };
      return requests.map(() => ({ status: 429, body }));
    }
  }

  const answers = result?.data?.batch?.[0];
  return requests.map((_request, index) => answers?.[index]);
};

export const fetchBatchResults = async (
  requests: readonly BatchSubrequest[],
): Promise<(BatchEntryResponse | undefined)[]> => {
  const rounds = await Promise.all(
    chunk(requests, batchLimits.requestsPerRound).map(fetchOneBatch),
  );
  return rounds.flat();
};
