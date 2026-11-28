/**
 * @atlas
 * @kind constructor
 * @constructs batchResultsFetcher
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type BatchResultsFetcher, batchExecute } from '@template/sdk';
import { makeAuthenticatedApiFetch } from '@template/ui/lib/makeAuthenticatedApiFetch';

export const makeAuthenticatedBatchResultsFetcher =
  (
    credentials: { token?: string | null; spoofUserEmail?: string | null } = {},
  ): BatchResultsFetcher =>
  async (paths) => {
    const runBatch = makeAuthenticatedApiFetch<
      Awaited<ReturnType<typeof batchExecute>>,
      Parameters<typeof batchExecute>[0]
    >((requestOptions) => batchExecute(requestOptions), { ...credentials, throwOnError: false });
    const response = await runBatch({
      body: {
        strategy: 'allowFailures',
        requests: [paths.map((path) => ({ method: 'GET' as const, path }))],
      },
    });
    return response?.data?.batch?.[0];
  };
