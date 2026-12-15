/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage, primitive:authz
 */
import { db } from '@template/db';
import type { Artifact, FileVersion } from '@template/db/generated/client/client';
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
import {
  fetchReadableFileVersionOrThrow,
  omitFileVersionKey,
  type PublicFileVersion,
  withLockedFileArtifact,
} from '#/modules/artifact/services/fileVersionUtils';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';

const assertActiveSha256Matches = (fileVersion: FileVersion, sha256?: string): void => {
  if (sha256 && fileVersion.sha256 !== sha256) {
    throw makeError({ status: 422, message: 'SHA-256 does not match confirmed version' });
  }
};

const assertConfirmableOrReturnActive = async (
  permix: Permix,
  fileVersion: FileVersion,
  sha256?: string,
): Promise<FileVersion | null> => {
  if (fileVersion.status === FileVersionStatus.active) {
    assertActiveSha256Matches(fileVersion, sha256);
    return fileVersion;
  }
  await assertTransition(permix, 'fileVersion', 'confirm', fileVersion, {
    status: FileVersionStatus.active,
  });
  return null;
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
  version: number,
  uploadKey: string,
): Promise<void> => {
  await withLockedFileArtifact(artifactId, async (locked) => {
    const current = await db.fileVersion.findUnique({
      where: { artifactId_version: { artifactId: locked.id, version } },
    });
    if (!current || current.status !== FileVersionStatus.pending) return;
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
  artifact: Artifact,
  input: { version: number; sha256?: string },
): Promise<PublicFileVersion> => {
  validateFileArtifact(artifact);
  const existing = await fetchReadableFileVersionOrThrow(permix, artifact, input.version);
  const alreadyActive = await assertConfirmableOrReturnActive(permix, existing, input.sha256);
  if (alreadyActive) return omitFileVersionKey(alreadyActive);

  const targetKey = fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7());
  try {
    await storage.copyObject({
      sourceBucket: 'user',
      sourceKey: existing.key,
      targetBucket: 'user',
      targetKey,
    });
  } catch (error) {
    if (isStorageNotFoundError(error)) {
      const latest = await fetchReadableFileVersionOrThrow(permix, artifact, input.version);
      if (latest.status === FileVersionStatus.active) {
        assertActiveSha256Matches(latest, input.sha256);
        return omitFileVersionKey(latest);
      }
      throw makeError({ status: 422, message: 'Uploaded object not found in storage' });
    }
    throw error;
  }

  let promoted = false;
  try {
    const head = await storage.headObject({ bucket: 'user', key: targetKey });
    const sizeMatches = head !== null && head.size === existing.size;
    const contentTypeMatches =
      head !== null &&
      normalizedContentType(head.contentType) === normalizedContentType(existing.contentType);

    if (!sizeMatches || !contentTypeMatches) {
      await failPendingFileVersion(permix, artifact.id, input.version, existing.key);
      throw makeError({
        status: 422,
        message: !sizeMatches
          ? 'Uploaded object size mismatch'
          : 'Uploaded object content type mismatch',
      });
    }

    const sha256 = await storage.fetchObjectSha256OrThrow({ bucket: 'user', key: targetKey });
    if (input.sha256 && sha256 !== input.sha256) {
      await failPendingFileVersion(permix, artifact.id, input.version, existing.key);
      throw makeError({ status: 422, message: 'Uploaded object SHA-256 mismatch' });
    }

    const confirmed = await withLockedFileArtifact(artifact.id, async (locked) => {
      const current = await fetchReadableFileVersionOrThrow(permix, locked, input.version);
      const activeRow = await assertConfirmableOrReturnActive(permix, current, input.sha256);
      if (activeRow) return activeRow;

      const updated = await db.fileVersion.update({
        where: { id: current.id },
        data: {
          status: FileVersionStatus.active,
          key: targetKey,
          sha256,
        },
      });
      promoted = true;
      db.onCommit(() => deleteObjectBestEffort(existing.key));
      return updated;
    });

    return omitFileVersionKey(confirmed);
  } finally {
    if (!promoted) await deleteObjectBestEffort(targetKey);
  }
};
