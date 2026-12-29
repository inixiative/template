/**
 * @atlas
 * @kind service
 * @partOf feature:files, primitive:authz
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import { uniq } from 'es-toolkit';
import { reconcileCapturedBindings } from '#/modules/resourceBinding/services/applyBindingReconciliation';
import { captureBindingsBeforeChange } from '#/modules/resourceBinding/services/captureBindingSnapshot';

/**
 * Reconciles active ResourceBindings whose backing ArtifactPermission has expired (`expiresAt <= now`).
 * Called by the periodic expiry cron job (globally), by `confirmFileVersion` / `revertFileVersion`
 * before acquiring file locks, and lazily by `downloadResourceBinding` if an expired binding is hit.
 * Each binding resolves its own latest expired cutoff timestamp `<= now` so unrelated earlier grants
 * never cut another owner's binding prematurely.
 */
export const reconcileExpiredArtifactBindings = async (options?: {
  artifactIds?: string[];
  now?: Date;
}): Promise<{ preserved: number; dropped: number }> => {
  const now = options?.now ?? new Date();
  const expiredRows = await db.withoutDeleted(() =>
    db.artifactEffectivePermission.findMany({
      where: {
        ...(options?.artifactIds ? { artifactId: { in: uniq(options.artifactIds) } } : {}),
        artifactPermission: { expiresAt: { lte: now } },
        artifact: { resourceBindings: { some: {} } },
      },
      select: { artifactId: true },
      distinct: ['artifactId'],
    }),
  );

  if (expiredRows.length === 0) return { preserved: 0, dropped: 0 };

  const artifactIds = expiredRows.map((row) => row.artifactId);
  const snapshot = await captureBindingsBeforeChange(artifactIds, { skipFolderSubtree: true });
  return reconcileCapturedBindings(snapshot, {
    afterAt: now,
    reuseBeforeAsAfter: true,
  });
};
