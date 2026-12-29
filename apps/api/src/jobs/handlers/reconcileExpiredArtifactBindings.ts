/**
 * @atlas
 * @kind job
 * @partOf feature:files, primitive:jobs
 * @uses infrastructure:prisma, primitive:logging
 */
import { LogScope, log } from '@template/shared/logger';
import { makeSingletonJob } from '#/jobs/makeSingletonJob';
import { reconcileExpiredArtifactBindings as runReconcileExpiredArtifactBindings } from '#/modules/resourceBinding/services/reconcileExpiredArtifactBindings';

export const reconcileExpiredArtifactBindings = makeSingletonJob(async () => {
  const { preserved, dropped } = await runReconcileExpiredArtifactBindings();
  if (preserved > 0 || dropped > 0) {
    log.info(
      `reconcileExpiredArtifactBindings: preserved=${preserved} dropped=${dropped}`,
      LogScope.job,
    );
  }
});
