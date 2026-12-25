/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui, primitive:batch
 * @uses primitive:sdk
 */
import { type BatchExecuteResponse, type BatchSubrequest, batchExecute } from '@template/sdk';
import { batchLimits } from '@template/shared/utils/batchLimits';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { chunk } from 'es-toolkit';

export type BatchEntryResponse = BatchExecuteResponse['data']['batch'][number][number];

const fetchOneBatch = async (
  requests: readonly BatchSubrequest[],
): Promise<readonly (BatchEntryResponse | undefined)[]> => {
  const response = await apiMutation(batchExecute)({
    body: {
      strategy: 'allowFailures',
      requests: [requests.map(({ path, headers }) => ({ method: 'GET' as const, path, headers }))],
    },
  }).catch(() => undefined);
  const answers = response?.data?.batch?.[0];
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
