/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage, primitive:authz
 */
import { db } from '@template/db';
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
import { isStorageNotFoundError, storage } from '#/lib/storage';
import { fetchArtifactOrThrow } from '#/modules/artifact/services/artifactPlacementUtils';
import {
  fetchReadableFileVersionByIdOrThrow,
  omitFileVersionKey,
  type PublicFileVersion,
  validateFileVersionReadable,
  withLockedFileArtifact,
} from '#/modules/artifact/services/fileVersionUtils';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';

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

const deleteObjectBestEffort = async (key: string): Promise<void> => {
  try {
    await storage.deleteObject({ bucket: 'user', key });
  } catch (error) {
    log.warn('fileVersion.storageCleanupFailed', { key, error });
  }
};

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
  const artifact = await fetchArtifactOrThrow(fileVersion.artifactId);
  validateFileArtifact(artifact);
  await validateFileVersionReadable(permix, artifact, fileVersion.version);
  if (fileVersion.status === FileVersionStatus.active) {
    validateActiveSha256Matches(fileVersion, input.sha256);
    return omitFileVersionKey(fileVersion);
  }
  await validatePendingConfirmTransition(permix, fileVersion);

  const targetKey = fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7());
  try {
    await storage.copyObject({
      sourceBucket: 'user',
      sourceKey: fileVersion.key,
      targetBucket: 'user',
      targetKey,
    });
  } catch (error) {
    if (isStorageNotFoundError(error)) {
      const latest = await db.fileVersion.findUnique({ where: { id: fileVersion.id } });
      if (latest?.status === FileVersionStatus.active) {
        validateActiveSha256Matches(latest, input.sha256);
        return omitFileVersionKey(latest);
      }
      throw makeError({ status: 422, message: 'Uploaded object not found in storage' });
    }
    throw error;
  }

  let promoted = false;
  try {
    const head = await storage.headObject({ bucket: 'user', key: targetKey });
    const sizeMatches = head !== null && head.size === fileVersion.size;
    const contentTypeMatches =
      head !== null &&
      normalizedContentType(head.contentType) === normalizedContentType(fileVersion.contentType);

    if (!sizeMatches || !contentTypeMatches) {
      await failPendingFileVersion(permix, artifact.id, fileVersion.id, fileVersion.key);
      throw makeError({
        status: 422,
        message: !sizeMatches
          ? 'Uploaded object size mismatch'
          : 'Uploaded object content type mismatch',
      });
    }

    const sha256 = await storage.fetchObjectSha256OrThrow({ bucket: 'user', key: targetKey });
    if (input.sha256 && sha256 !== input.sha256) {
      await failPendingFileVersion(permix, artifact.id, fileVersion.id, fileVersion.key);
      throw makeError({ status: 422, message: 'Uploaded object SHA-256 mismatch' });
    }

    const committed = await withLockedFileArtifact(artifact.id, async (locked) => {
      const current = await fetchReadableFileVersionByIdOrThrow(permix, locked, fileVersion.id);
      if (current.status === FileVersionStatus.active) {
        validateActiveSha256Matches(current, input.sha256);
        return { fileVersion: current, promoted: false };
      }
      await validatePendingConfirmTransition(permix, current);

      const updated = await db.fileVersion.update({
        where: { id: current.id },
        data: {
          status: FileVersionStatus.active,
          key: targetKey,
          sha256,
        },
      });
      db.onCommit(() => deleteObjectBestEffort(fileVersion.key));
      return { fileVersion: updated, promoted: true };
    });
    promoted = committed.promoted;

    return omitFileVersionKey(committed.fileVersion);
  } finally {
    if (!promoted) await deleteObjectBestEffort(targetKey);
  }
};
