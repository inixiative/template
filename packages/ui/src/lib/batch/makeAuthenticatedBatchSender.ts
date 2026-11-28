/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type BatchRequestSender, batchExecute } from '@template/sdk';
import { makeAuthenticatedApiFetch } from '@template/ui/lib/makeAuthenticatedApiFetch';

export type AuthenticatedBatchSenderOptions = {
  token?: string | null;
  spoofUserEmail?: string | null;
};

export const makeAuthenticatedBatchSender =
  ({ token, spoofUserEmail }: AuthenticatedBatchSenderOptions = {}): BatchRequestSender =>
  async (paths) => {
    const runBatch = makeAuthenticatedApiFetch<
      Awaited<ReturnType<typeof batchExecute>>,
      Parameters<typeof batchExecute>[0]
    >((requestOptions) => batchExecute(requestOptions), {
      token,
      spoofUserEmail,
      throwOnError: false,
    });
    const response = await runBatch({
      body: {
        strategy: 'allowFailures',
        requests: [paths.map((path) => ({ method: 'GET' as const, path }))],
      },
    });
    return response?.data?.batch?.[0];
  };
