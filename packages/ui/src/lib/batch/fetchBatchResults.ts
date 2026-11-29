/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type BatchResultsFetcher, batchExecute } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';

export const fetchBatchResults: BatchResultsFetcher = async (paths) => {
  const response = await apiMutation(batchExecute)({
    body: {
      strategy: 'allowFailures',
      requests: [paths.map((path) => ({ method: 'GET' as const, path }))],
    },
  });
  return response.data?.batch[0];
};
