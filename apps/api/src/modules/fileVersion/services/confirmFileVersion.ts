/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage, mutex, primitive:authz
 */
import { db, makeLock } from '@template/db';
import type { FileVersion } from '@template/db/generated/client/client';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import {
  fileStorageKey,
  fileStorageKeyNamespace,
  normalizedContentType,
} from '@template/shared/artifact';
import { log } from '@template/shared/logger';
import { makeError } from '#/lib/errors';
import { assertTransition } from '#/lib/permissions/assertTransition';
import { storage } from '#/lib/storage';
import { fetchArtifact } from '#/modules/artifact/services/artifactPlacementUtils';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';
import {
  fetchReadableFileVersionById,
  omitFileVersionKey,
  type PublicFileVersion,
  withLockedFileArtifact,
} from '#/modules/fileVersion/services/fileVersionUtils';
import { reconcileExpiredArtifactBindings } from '#/modules/resourceBinding/services/reconcileExpiredArtifactBindings';

const CONFIRM_LOCK = { ttlMs: 30_000, heartbeatMs: 10_000 };
const CONFIRM_LOCK_WAIT_MS = 15_000;

const validateActiveSha256Matches = (fileVersion: FileVersion, sha256?: string): void => {
  if (sha256 && fileVersion.sha256 !== sha256) {
    throw makeError({ status: 422, message: 'SHA-256 does not match confirmed version' });
  }
};

const validatePendingConfirmTransition = async (
  permix: Permix,
  fileVersion: FileVersion,
): Promise<void> => {
  await assertTransition(permix, 'fileVersion', 'confirm', fileVersion, {
    status: FileVersionStatus.active,
  });
};

const deleteObjectBestEffort = (key: string): Promise<void> =>
  storage
    .deleteObject({ bucket: 'user', key })
    .catch((error) => log.warn('fileVersion.storageCleanupFailed', { key, error }));

const failPendingFileVersion = async (
  permix: Permix,
  artifactId: string,
  fileVersionId: string,
  uploadKey: string,
): Promise<void> => {
  await withLockedFileArtifact(artifactId, async (locked) => {
    const current = await db.fileVersion.findUnique({ where: { id: fileVersionId } });
    if (
      !current ||
      current.artifactId !== locked.id ||
      current.status !== FileVersionStatus.pending
    ) {
      return;
    }
    await assertTransition(permix, 'fileVersion', 'fail', current, {
      status: FileVersionStatus.failed,
    });
    await db.fileVersion.update({
      where: { id: current.id },
      data: { status: FileVersionStatus.failed },
    });
    db.onCommit(() => deleteObjectBestEffort(uploadKey));
  });
};

export const confirmFileVersion = async (
  permix: Permix,
  fileVersion: FileVersion,
  input: { sha256?: string },
): Promise<PublicFileVersion> => {
  const artifact = await fetchArtifact(fileVersion.artifactId);
  validateFileArtifact(artifact);

  const lockOptions = {
    ...CONFIRM_LOCK,
    service: 'fileVersion:confirm',
    identifier: fileVersion.id,
  };
  const acquireOptions = {
    waitMs: CONFIRM_LOCK_WAIT_MS,
    onTimeout: () =>
      makeError({
        status: 409,
        message: 'Another confirmation for this file version is still in progress; please retry',
      }),
  };

  const runConfirm = async (): Promise<PublicFileVersion> => {
    const latest = await fetchReadableFileVersionById(permix, artifact, fileVersion.id);
    if (latest.status === FileVersionStatus.active) {
      validateActiveSha256Matches(latest, input.sha256);
      return omitFileVersionKey(latest);
    }
    await validatePendingConfirmTransition(permix, latest);

    const targetKey = fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7());
    await storage.copyObject({
      sourceBucket: 'user',
      sourceKey: latest.key,
      targetBucket: 'user',
      targetKey,
    });

    let promoted = false;
    try {
      const head = await storage.headObject({ bucket: 'user', key: targetKey });
      const sizeMatches = head !== null && head.size === latest.size;
      const contentTypeMatches =
        head !== null &&
        normalizedContentType(head.contentType) === normalizedContentType(latest.contentType);

      if (!sizeMatches || !contentTypeMatches) {
        await failPendingFileVersion(permix, artifact.id, latest.id, latest.key);
        throw makeError({
          status: 422,
          message: !sizeMatches
            ? 'Uploaded object size mismatch'
            : 'Uploaded object content type mismatch',
        });
      }

      const sha256 = await storage.fetchObjectSha256({ bucket: 'user', key: targetKey });
      if (input.sha256 && sha256 !== input.sha256) {
        await failPendingFileVersion(permix, artifact.id, latest.id, latest.key);
        throw makeError({ status: 422, message: 'Uploaded object SHA-256 mismatch' });
      }

      // why: cut any bindings whose grant already expired before taking file locks or activating
      // a new version (avoids acquiring Redis locks inside withLockedFileArtifact's Postgres txn).
      await reconcileExpiredArtifactBindings({ artifactIds: [artifact.id] });

      const committed = await withLockedFileArtifact(artifact.id, async (locked) => {
        const current = await fetchReadableFileVersionById(permix, locked, latest.id);
        if (current.status === FileVersionStatus.active) {
          validateActiveSha256Matches(current, input.sha256);
          return { fileVersion: current, promoted: false };
        }
        await validatePendingConfirmTransition(permix, current);

        const updated = await db.fileVersion.update({
          where: { id: current.id },
          data: {
            status: FileVersionStatus.active,
            confirmedAt: new Date(),
            key: targetKey,
            sha256,
          },
        });
        db.onCommit(() => deleteObjectBestEffort(latest.key));
        return { fileVersion: updated, promoted: true };
      });
      promoted = committed.promoted;

      return omitFileVersionKey(committed.fileVersion);
    } finally {
      if (!promoted) await deleteObjectBestEffort(targetKey);
    }
  };

  if (db.isInTxn()) return db.withLockUntilSettled(lockOptions, runConfirm, acquireOptions);

  const lock = makeLock(lockOptions);
  await lock.acquire(acquireOptions);
  try {
    return await runConfirm();
  } finally {
    await lock.release();
  }
};
