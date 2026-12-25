/**
 * @atlas
 * @kind service
 * @partOf primitive:batch
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import { ConcurrencyType, minimumConcurrencyLimitFor } from '@template/shared/utils';
import {
  refreshBatchContext,
  registerBatch,
  unregisterBatch,
} from '#/modules/batch/services/batchRegistry';
import { interpolateBatchableRequest } from '#/modules/batch/services/interpolation';
import { executeRequest } from '#/modules/batch/services/strategies/executeRequest';
import type { RequestResult, StrategyExecutor } from '#/modules/batch/services/strategies/types';

const batchStatusOf = (failedRequests: number, successfulRequests: number) => {
  if (failedRequests === 0) return 'success';
  if (successfulRequests === 0) return 'failed';
  return 'partialSuccess';
};

export const failOnRound: StrategyExecutor = async (
  app,
  rounds,
  sharedHeaders,
  baseRequest,
  baseContext,
  _timeout,
) => {
  const batchId = Bun.randomUUIDv7();
  registerBatch(batchId, baseContext);

  const results: RequestResult[][] = [];
  const totalRequests = rounds.reduce((sum, round) => sum + round.length, 0);
  let completedRounds = 0;
  let successfulRequests = 0;
  let failedRequests = 0;

  try {
    for (let roundIndex = 0; roundIndex < rounds.length; roundIndex++) {
      const round = rounds[roundIndex];

      const roundThunks = round.map((request) => async (): Promise<RequestResult> => {
        try {
          const interpolatedRequest = interpolateBatchableRequest(app, request, {
            results,
            currentRound: roundIndex,
          });
          const result = await executeRequest(
            app,
            interpolatedRequest,
            batchId,
            sharedHeaders,
            baseRequest,
          );
          if (result.error) {
            failedRequests++;
          } else {
            successfulRequests++;
          }
          return result;
        } catch (error) {
          failedRequests++;
          return {
            status: 500,
            body: null,
            error: error instanceof Error ? error.message : 'Unknown error',
          };
        }
      });

      const roundResults = await db.parallel(roundThunks, {
        concurrency: minimumConcurrencyLimitFor([ConcurrencyType.db]),
      });
      results.push(roundResults);
      completedRounds++;

      const hasFailures = roundResults.some((r) => r.error);
      if (hasFailures) {
        break;
      }

      if (roundIndex < rounds.length - 1) {
        await refreshBatchContext(batchId);
      }
    }

    const status = batchStatusOf(failedRequests, successfulRequests);

    return {
      batch: results,
      summary: {
        totalRounds: rounds.length,
        completedRounds,
        totalRequests,
        successfulRequests,
        failedRequests,
        strategy: 'failOnRound',
        status,
      },
    };
  } finally {
    unregisterBatch(batchId);
  }
};
