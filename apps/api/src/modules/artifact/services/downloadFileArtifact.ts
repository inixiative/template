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
  contentDispositionForDownload,
  FILE_PRESIGN_EXPIRES_SECONDS,
} from '@template/shared/artifact';
import { log } from '@template/shared/logger';
import { makeError } from '#/lib/errors';
import { type PresignGetResult, storage } from '#/lib/storage';
import {
  fetchArtifactMinimumReadableVersionOrThrow,
  fetchReadableFileVersionOrThrow,
} from '#/modules/artifact/services/fileVersionUtils';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';

export const downloadFileArtifact = async (
  permix: Permix,
  artifact: Artifact,
  input: { version?: number; disposition: 'inline' | 'attachment' },
): Promise<
  PresignGetResult & {
    version: number;
    contentType: string;
    size: number;
    sha256: string | null;
    name: string;
  }
> => {
  validateFileArtifact(artifact);
  let target: FileVersion;
  if (input.version !== undefined) {
    target = await fetchReadableFileVersionOrThrow(permix, artifact, input.version);
    if (target.status !== FileVersionStatus.active) {
      throw makeError({ status: 404, message: 'File version is not active' });
    }
  } else {
    const minimumVersion = await fetchArtifactMinimumReadableVersionOrThrow(permix, artifact);
    const latest = await db.fileVersion.findFirst({
      where: { artifactId: artifact.id, status: FileVersionStatus.active },
      orderBy: { version: 'desc' },
    });
    if (!latest) throw makeError({ status: 404, message: 'No active file version available' });
    if (latest.version < minimumVersion) throw makeError({ status: 403, message: 'Forbidden' });
    target = latest;
  }

  const presigned = await storage.presignGet({
    bucket: 'user',
    key: target.key,
    expiresInSeconds: FILE_PRESIGN_EXPIRES_SECONDS,
    responseContentDisposition: contentDispositionForDownload(
      artifact.name,
      target.contentType,
      input.disposition,
    ),
    responseContentType: target.contentType,
  });

  log.info('artifact.download', {
    artifactId: artifact.id,
    fileVersionId: target.id,
    version: target.version,
    disposition: input.disposition,
  });

  return {
    ...presigned,
    version: target.version,
    contentType: target.contentType,
    size: target.size,
    sha256: target.sha256,
    name: artifact.name,
  };
};
