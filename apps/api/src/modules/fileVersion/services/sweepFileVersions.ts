/**
 * @atlas
 * @kind service
 * @partOf feature:files, primitive:jobs
 * @uses infrastructure:prisma, infrastructure:storage, mutex
 */
import { db } from '@template/db';
import type { Artifact, FileVersion } from '@template/db/generated/client/client';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import {
  FILE_PENDING_GRACE_SECONDS,
  FILE_PRESIGN_EXPIRES_SECONDS,
  FILE_PURGE_RETENTION_DAYS,
  FILE_SWEEP_BATCH_LIMIT,
  fileStorageKeyNamespace,
} from '@template/shared/artifact';
import { LogScope, log } from '@template/shared/logger';
import { groupBy, uniq } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import { assertSystemTransition } from '#/lib/permissions/assertTransition';
import { storage } from '#/lib/storage';
import { tryWithFileVersionConfirmLock } from '#/modules/fileVersion/services/fileVersionUtils';

export type SweepFileVersionsOptions = {
  now?: Date;
  retentionDays?: number;
  batchLimit?: number;
};

export type SweepFileVersionsResult = {
  expiredPending: number;
  resumedKeys: number;
  purgedKeys: number;
  purgedVersions: number;
};

const UPLOAD_KEY_PREFIX = `${fileStorageKeyNamespace.upload}/`;

const expireStalePendingVersions = async (now: Date, batchLimit: number): Promise<number> => {
  const pendingCutoff = new Date(
    now.getTime() - (FILE_PRESIGN_EXPIRES_SECONDS + FILE_PENDING_GRACE_SECONDS) * 1000,
  );
  const candidates = await db.withDeleted(() =>
    db.fileVersion.findMany({
      where: {
        status: FileVersionStatus.pending,
        createdAt: { lt: pendingCutoff },
      },
      orderBy: { createdAt: 'asc' },
      take: batchLimit,
    }),
  );

  let expiredPending = 0;
  for (const candidate of candidates) {
    try {
      const attempt = await tryWithFileVersionConfirmLock(candidate.id, async () => {
        const current = await db.withDeleted(() =>
          db.fileVersion.findUnique({ where: { id: candidate.id } }),
        );
        if (!current || current.status !== FileVersionStatus.pending) return false;
        assertSystemTransition('fileVersion', 'expire', current, {
          status: FileVersionStatus.failed,
        });
        // Delete staging object before marking failed so a transient storage error retries cleanly.
        if (current.key.startsWith(UPLOAD_KEY_PREFIX)) {
          await storage.deleteObject({ bucket: 'user', key: current.key });
        }
        // Fence on status=pending so Redis lock lease loss cannot overwrite a confirmed active row.
        const updated = await db.withDeleted(() =>
          db.fileVersion.updateManyAndReturn({
            where: { id: current.id, status: FileVersionStatus.pending },
            data: { status: FileVersionStatus.failed },
          }),
        );
        return updated.length > 0;
      });
      if (attempt.acquired && attempt.value) expiredPending++;
    } catch (error) {
      log.warn(
        'sweepFileVersions.expirePendingFailed',
        { fileVersionId: candidate.id, error },
        LogScope.job,
      );
    }
  }
  return expiredPending;
};

const finishPurgingKey = async (key: string, purgingRows: FileVersion[]): Promise<number> => {
  if (purgingRows.length === 0) return 0;
  for (const row of purgingRows) {
    assertSystemTransition('fileVersion', 'finishPurge', row, {
      status: FileVersionStatus.purged,
    });
  }
  await storage.deleteObject({ bucket: 'user', key });
  const finished = await db.withDeleted(() =>
    db.fileVersion.updateManyAndReturn({
      where: {
        id: { in: purgingRows.map((row) => row.id) },
        status: FileVersionStatus.purging,
      },
      data: { status: FileVersionStatus.purged },
    }),
  );
  return finished.length;
};

const resumeInterruptedPurges = async (
  batchLimit: number,
): Promise<{ resumedKeys: number; purgedVersions: number }> => {
  const pageSize = Math.max(batchLimit, FILE_SWEEP_BATCH_LIMIT);
  let afterKey: string | undefined;
  let resumedKeys = 0;
  let purgedVersions = 0;

  while (resumedKeys < batchLimit) {
    const page = await db.withDeleted(() =>
      db.fileVersion.findMany({
        where: {
          status: FileVersionStatus.purging,
          ...(afterKey !== undefined ? { key: { gt: afterKey } } : {}),
        },
        select: { key: true },
        distinct: ['key'],
        orderBy: { key: 'asc' },
        take: pageSize,
      }),
    );
    if (page.length === 0) break;

    const pageKeys = page.map((row) => row.key);
    const allForPage = await db.withDeleted(() =>
      db.fileVersion.findMany({ where: { key: { in: pageKeys } } }),
    );
    const rowsByKey = groupBy(allForPage, (row) => row.key);

    for (const key of pageKeys) {
      if (resumedKeys >= batchLimit) break;
      try {
        const allForKey = rowsByKey[key] ?? [];
        const hasUnclaimedLive = allForKey.some(
          (row) =>
            row.status === FileVersionStatus.active || row.status === FileVersionStatus.pending,
        );
        if (hasUnclaimedLive) {
          log.error('sweepFileVersions.purgingKeyStillReferenced', { key }, LogScope.job);
          continue;
        }
        const purgingRows = allForKey.filter((row) => row.status === FileVersionStatus.purging);
        if (purgingRows.length === 0) continue;
        const finishedCount = await finishPurgingKey(key, purgingRows);
        if (finishedCount > 0) {
          resumedKeys++;
          purgedVersions += finishedCount;
        }
      } catch (error) {
        log.warn('sweepFileVersions.resumePurgeFailed', { key, error }, LogScope.job);
      }
    }

    if (page.length < pageSize) break;
    afterKey = pageKeys[pageKeys.length - 1];
  }

  return { resumedKeys, purgedVersions };
};

const isKeyPurgeable = (rows: FileVersion[], purgeCutoff: Date): boolean =>
  rows.length > 0 &&
  rows.every(
    (row) =>
      row.deletedAt !== null &&
      row.deletedAt <= purgeCutoff &&
      row.status !== FileVersionStatus.pending,
  );

const claimKeyForPurge = async (
  key: string,
  initialRows: FileVersion[],
  purgeCutoff: Date,
): Promise<FileVersion[] | null> => {
  if (!isKeyPurgeable(initialRows, purgeCutoff)) return null;

  return db.txn(async () => {
    const initialArtifactIds = uniq(initialRows.map((row) => row.artifactId)).sort();
    // Lock referencing Artifact rows (including deleted ones) so a concurrent revive serializes with purge.
    await db.withDeleted(() =>
      db.findForUpdate<Artifact>('Artifact', { id: { in: initialArtifactIds } }),
    );

    const allForKey = await db.withDeleted(() => db.fileVersion.findMany({ where: { key } }));
    if (!isKeyPurgeable(allForKey, purgeCutoff)) return null;

    // If another Artifact row acquired this key before our lock, bail out and retry next sweep.
    const lockedArtifactSet = new Set(initialArtifactIds);
    const artifactIds = uniq(allForKey.map((row) => row.artifactId));
    if (artifactIds.some((id) => !lockedArtifactSet.has(id))) return null;

    // Never purge bytes while any live (not-deleted) ResourceBinding still points at an artifact using this key.
    const liveBindingCount = await db.withoutDeleted(() =>
      db.resourceBinding.count({
        where: { sourceModel: 'Artifact', sourceArtifactId: { in: artifactIds } },
      }),
    );
    if (liveBindingCount > 0) return null;

    const activeRows = allForKey.filter((row) => row.status === FileVersionStatus.active);
    if (activeRows.length === 0) return null;

    for (const row of activeRows) {
      assertSystemTransition('fileVersion', 'purge', row, { status: FileVersionStatus.purging });
    }

    return db.withDeleted(() =>
      db.fileVersion.updateManyAndReturn({
        where: {
          id: { in: activeRows.map((row) => row.id) },
          status: FileVersionStatus.active,
        },
        data: { status: FileVersionStatus.purging },
      }),
    );
  });
};

const purgeExpiredDeletedKeys = async (
  now: Date,
  retentionDays: number,
  batchLimit: number,
): Promise<{ purgedKeys: number; purgedVersions: number }> => {
  const purgeCutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
  const pageSize = Math.max(batchLimit, FILE_SWEEP_BATCH_LIMIT);
  let afterKey: string | undefined;
  let purgedKeys = 0;
  let purgedVersions = 0;

  // Keyset-paginate past keys pinned by live copies or bindings so they cannot starve purgeable keys.
  while (purgedKeys < batchLimit) {
    const page = await db.withDeleted(() =>
      db.fileVersion.findMany({
        where: {
          status: FileVersionStatus.active,
          deletedAt: { lte: purgeCutoff },
          ...(afterKey !== undefined ? { key: { gt: afterKey } } : {}),
        },
        select: { key: true },
        distinct: ['key'],
        orderBy: { key: 'asc' },
        take: pageSize,
      }),
    );
    if (page.length === 0) break;

    const pageKeys = page.map((row) => row.key);
    const allForPage = await db.withDeleted(() =>
      db.fileVersion.findMany({ where: { key: { in: pageKeys } } }),
    );
    const rowsByKey = groupBy(allForPage, (row) => row.key);

    // Pre-filter in batch before taking any transaction or row locks.
    const preEligibleKeys = pageKeys.filter((key) =>
      isKeyPurgeable(rowsByKey[key] ?? [], purgeCutoff),
    );
    const candidateArtifactIds = uniq(
      preEligibleKeys.flatMap((key) => (rowsByKey[key] ?? []).map((row) => row.artifactId)),
    );
    const boundArtifactRows =
      candidateArtifactIds.length > 0
        ? await db.withoutDeleted(() =>
            db.resourceBinding.findMany({
              where: { sourceModel: 'Artifact', sourceArtifactId: { in: candidateArtifactIds } },
              select: { sourceArtifactId: true },
              distinct: ['sourceArtifactId'],
            }),
          )
        : [];
    const boundArtifactIds = new Set(
      boundArtifactRows.map((row) => row.sourceArtifactId).filter(Boolean),
    );

    for (const key of preEligibleKeys) {
      if (purgedKeys >= batchLimit) break;
      const keyRows = rowsByKey[key] ?? [];
      if (keyRows.some((row) => boundArtifactIds.has(row.artifactId))) continue;
      try {
        const claimed = await claimKeyForPurge(key, keyRows, purgeCutoff);
        if (!claimed || claimed.length === 0) continue;
        const finishedCount = await finishPurgingKey(key, claimed);
        if (finishedCount > 0) {
          purgedKeys++;
          purgedVersions += finishedCount;
        }
      } catch (error) {
        log.warn('sweepFileVersions.purgeKeyFailed', { key, error }, LogScope.job);
      }
    }

    if (page.length < pageSize) break;
    afterKey = pageKeys[pageKeys.length - 1];
  }

  return { purgedKeys, purgedVersions };
};

/**
 * Single `FileVersion.status` sweeper (FEAT-030 Pass 3):
 * 1. Expires stale `pending` uploads (`pending → failed`) and deletes their `uploads/{id}` staging objects.
 * 2. Resumes any `purging` keys interrupted by a prior worker crash (`purging → deleteObject → purged`).
 * 3. Claims and purges tombstoned `active` keys past retention (`active → purging → deleteObject → purged`)
 *    only when every `FileVersion` sharing the immutable key is past retention and no live `ResourceBinding`
 *    references any artifact holding that key.
 */
export const sweepFileVersions = async (
  options: SweepFileVersionsOptions = {},
): Promise<SweepFileVersionsResult> => {
  const now = options.now ?? new Date();
  const retentionDays = options.retentionDays ?? FILE_PURGE_RETENTION_DAYS;
  const batchLimit = options.batchLimit ?? FILE_SWEEP_BATCH_LIMIT;

  if (!Number.isFinite(retentionDays) || retentionDays < 0) {
    throw makeError({ status: 422, message: 'retentionDays must be a non-negative number' });
  }
  if (!Number.isInteger(batchLimit) || batchLimit <= 0) {
    throw makeError({ status: 422, message: 'batchLimit must be a positive integer' });
  }

  const expiredPending = await expireStalePendingVersions(now, batchLimit);
  const resumed = await resumeInterruptedPurges(batchLimit);
  const purged = await purgeExpiredDeletedKeys(now, retentionDays, batchLimit);

  return {
    expiredPending,
    resumedKeys: resumed.resumedKeys,
    purgedKeys: purged.purgedKeys,
    purgedVersions: resumed.purgedVersions + purged.purgedVersions,
  };
};
