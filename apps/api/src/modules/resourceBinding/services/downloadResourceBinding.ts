/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage
 */
import { db } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { resourceBindingType } from '@template/shared/resourceBinding';
import { makeError } from '#/lib/errors';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';
import {
  type FileDownloadResult,
  presignFileVersionDownload,
} from '#/modules/fileVersion/services/downloadFile';

export const downloadResourceBinding = async (
  binding: ResourceBinding,
  input: { disposition: 'inline' | 'attachment' },
): Promise<FileDownloadResult> => {
  if (binding.sourceModel !== 'Artifact' || !binding.sourceArtifactId) {
    throw makeError({ status: 422, message: 'Only Artifact bindings can be downloaded' });
  }
  const artifact = await db.artifact.findUnique({ where: { id: binding.sourceArtifactId } });
  if (!artifact) throw makeError({ status: 404, message: 'Artifact not found' });

  validateFileArtifact(artifact);
  const type = resourceBindingType(binding.targetModel, binding.bindingType);
  const latest = await db.fileVersion.findFirst({
    where: {
      artifactId: artifact.id,
      status: FileVersionStatus.active,
      ...(type?.artifact.contentTypePrefix
        ? { contentType: { startsWith: type.artifact.contentTypePrefix, mode: 'insensitive' } }
        : {}),
    },
    orderBy: { version: 'desc' },
  });
  if (!latest) throw makeError({ status: 404, message: 'No active file version available' });

  return presignFileVersionDownload(artifact, latest, input.disposition);
};
