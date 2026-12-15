/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage, primitive:authz
 */
import type { z } from '@hono/zod-openapi';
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
import { storage } from '#/lib/storage';
import { fetchArtifactOrThrow } from '#/modules/artifact/services/artifactPlacementUtils';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';
import type { fileDownloadResponseSchema } from '#/modules/fileVersion/schemas/fileVersionSchemas';
import {
  fetchArtifactMinimumReadableVersionOrThrow,
  validateFileVersionReadable,
} from '#/modules/fileVersion/services/fileVersionUtils';

type FileDownloadResult = z.infer<typeof fileDownloadResponseSchema>;

const presignFileVersionDownload = async (
  artifact: Artifact,
  target: FileVersion,
  disposition: 'inline' | 'attachment',
): Promise<FileDownloadResult> => {
  const presigned = await storage.presignGet({
    bucket: 'user',
    key: target.key,
    expiresInSeconds: FILE_PRESIGN_EXPIRES_SECONDS,
    responseContentDisposition: contentDispositionForDownload(
      artifact.name,
      target.contentType,
      disposition,
    ),
    responseContentType: target.contentType,
  });

  log.info('artifact.download', {
    artifactId: artifact.id,
    fileVersionId: target.id,
    version: target.version,
    disposition,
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

export const downloadFileArtifact = async (
  permix: Permix,
  artifact: Artifact,
  input: { disposition: 'inline' | 'attachment' },
): Promise<FileDownloadResult> => {
  validateFileArtifact(artifact);
  const minimumReadableVersion = await fetchArtifactMinimumReadableVersionOrThrow(permix, artifact);
  const latest = await db.fileVersion.findFirst({
    where: { artifactId: artifact.id, status: FileVersionStatus.active },
    orderBy: { version: 'desc' },
  });
  if (!latest) throw makeError({ status: 404, message: 'No active file version available' });
  if (latest.version < minimumReadableVersion) {
    throw makeError({ status: 403, message: 'Forbidden' });
  }
  return presignFileVersionDownload(artifact, latest, input.disposition);
};

export const downloadFileVersion = async (
  permix: Permix,
  fileVersion: FileVersion,
  input: { disposition: 'inline' | 'attachment' },
): Promise<FileDownloadResult> => {
  const artifact = await fetchArtifactOrThrow(fileVersion.artifactId);
  validateFileArtifact(artifact);
  await validateFileVersionReadable(permix, artifact, fileVersion.version);
  if (fileVersion.status !== FileVersionStatus.active) {
    throw makeError({ status: 404, message: 'File version is not active' });
  }
  return presignFileVersionDownload(artifact, fileVersion, input.disposition);
};
