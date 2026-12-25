import type { BatchEntryResponse } from '@template/ui/lib/batch/fetchBatchResults';

export const batchExecuteResponse = (round: readonly BatchEntryResponse[]): Response =>
  Response.json({
    data: {
      batch: [round],
      summary: {
        totalRounds: 1,
        completedRounds: 1,
        totalRequests: round.length,
        successfulRequests: round.filter((entry) => entry.status < 300).length,
        failedRequests: round.filter((entry) => entry.status >= 300).length,
        strategy: 'allowFailures',
        status: round.every((entry) => entry.status < 300) ? 'success' : 'partialSuccess',
      },
    },
  });
