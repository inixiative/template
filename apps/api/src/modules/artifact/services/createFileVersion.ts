/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage, primitive:authz
 */
import { db } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import {
  FILE_MAX_PENDING_VERSIONS,
  FILE_PENDING_GRACE_SECONDS,
  FILE_PRESIGN_EXPIRES_SECONDS,
  fileStorageKey,
  fileStorageKeyNamespace,
} from '@template/shared/artifact';
import { makeError } from '#/lib/errors';
import { type PresignPostResult, storage } from '#/lib/storage';
import {
  fetchArtifactMinimumReadableVersionOrThrow,
  fetchNextFileVersionNumber,
  omitFileVersionKey,
  type PublicFileVersion,
  withLockedFileArtifact,
} from '#/modules/artifact/services/fileVersionUtils';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';

export const createFileVersion = async (
  permix: Permix,
  artifact: Artifact,
  input: { contentType: string; size: number; description?: string | null },
): Promise<{ fileVersion: PublicFileVersion; upload: PresignPostResult }> => {
  validateFileArtifact(artifact);
  const id = Bun.randomUUIDv7();
  const key = fileStorageKey(fileStorageKeyNamespace.upload, id);
  const upload = await storage.presignPost({
    bucket: 'user',
    key,
    contentType: input.contentType,
    contentLengthRange: [input.size, input.size],
    expiresInSeconds: FILE_PRESIGN_EXPIRES_SECONDS,
  });

  const activeWindowStart = new Date(
    Date.now() - (FILE_PRESIGN_EXPIRES_SECONDS + FILE_PENDING_GRACE_SECONDS) * 1000,
  );
  const fileVersion = await withLockedFileArtifact(artifact.id, async (locked) => {
    const minimumReadableVersion = await fetchArtifactMinimumReadableVersionOrThrow(permix, locked);
    const pendingCount = await db.fileVersion.count({
      where: {
        artifactId: locked.id,
        status: FileVersionStatus.pending,
        createdAt: { gte: activeWindowStart },
      },
    });
    if (pendingCount >= FILE_MAX_PENDING_VERSIONS) {
      throw makeError({
        status: 422,
        message: `At most ${FILE_MAX_PENDING_VERSIONS} active pending uploads are allowed per file`,
      });
    }
    const version = await fetchNextFileVersionNumber(locked.id);
    if (version < minimumReadableVersion) {
      throw makeError({ status: 403, message: 'Forbidden' });
    }
    return db.fileVersion.create({
      data: {
        id,
        artifactId: locked.id,
        version,
        key,
        contentType: input.contentType,
        size: input.size,
        description: input.description || null,
        status: FileVersionStatus.pending,
      },
    });
  });

  return { fileVersion: omitFileVersionKey(fileVersion), upload };
};
