/**
 * @atlas
 * @kind job
 * @partOf feature:files, primitive:jobs
 * @uses infrastructure:prisma, infrastructure:storage, primitive:logging
 */
import { LogScope, log } from '@template/shared/logger';
import { makeSingletonJob } from '#/jobs/makeSingletonJob';
import type { JobHandler } from '#/jobs/types';
import { sweepFileVersions as runSweepFileVersions } from '#/modules/fileVersion/services/sweepFileVersions';

export type SweepFileVersionsPayload =
  | {
      retentionDays?: number;
      batchLimit?: number;
    }
  | undefined;

export const sweepFileVersions: JobHandler<SweepFileVersionsPayload> = makeSingletonJob(
  async (_ctx, payload) => {
    const result = await runSweepFileVersions({
      retentionDays: payload?.retentionDays,
      batchLimit: payload?.batchLimit,
    });
    if (
      result.expiredPending > 0 ||
      result.resumedKeys > 0 ||
      result.purgedKeys > 0 ||
      result.purgedVersions > 0
    ) {
      log.info(
        `sweepFileVersions: expiredPending=${result.expiredPending} resumedKeys=${result.resumedKeys} purgedKeys=${result.purgedKeys} purgedVersions=${result.purgedVersions}`,
        LogScope.job,
      );
    }
  },
);
