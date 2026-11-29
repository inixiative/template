/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type BatchExecuteResponse, type BatchSubrequest, batchExecute } from '@template/sdk';
import { batchLimits } from '@template/shared/utils/batchLimits';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { chunk } from 'lodash-es';

export type BatchEntryResponse = BatchExecuteResponse['data']['batch'][number][number];

const fetchBatchRound = async (
  requests: BatchSubrequest[],
): Promise<readonly (BatchEntryResponse | undefined)[]> => {
  const unanswered = requests.map(() => undefined);
  const response = await apiMutation(batchExecute)({
    body: {
      strategy: 'allowFailures',
      requests: [requests.map(({ path, headers }) => ({ method: 'GET' as const, path, headers }))],
    },
  }).catch(() => undefined);
  return response?.data?.batch[0] ?? unanswered;
};

export const fetchBatchResults = async (
  requests: BatchSubrequest[],
): Promise<(BatchEntryResponse | undefined)[]> => {
  const rounds = await Promise.all(
    chunk(requests, batchLimits.requestsPerRound).map(fetchBatchRound),
  );
  return rounds.flat();
};
