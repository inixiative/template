/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage
 */
import { db, hydrate } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { artifactMinimumReadableVersion } from '@template/permissions/rebac/artifactAccess';
import { resourceBindingType } from '@template/shared/resourceBinding';
import { makeError } from '#/lib/errors';
import { sameArtifactOwner } from '#/modules/artifact/services/artifactOwner';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';
import {
  type FileDownloadResult,
  presignFileVersionDownload,
} from '#/modules/fileVersion/services/downloadFile';
import { fetchOwnerPermix } from '#/modules/resourceBinding/services/fetchOwnerPermix';
import { reconcileExpiredArtifactBindings } from '#/modules/resourceBinding/services/reconcileExpiredArtifactBindings';

export const downloadResourceBinding = async (
  binding: ResourceBinding,
  input: { disposition: 'inline' | 'attachment' },
): Promise<FileDownloadResult> => {
  if (binding.sourceModel !== 'Artifact' || !binding.sourceArtifactId) {
    throw makeError({ status: 422, message: 'Only Artifact bindings can be downloaded' });
  }
  let artifact = await db.artifact.findUnique({ where: { id: binding.sourceArtifactId } });
  if (!artifact) throw makeError({ status: 404, message: 'Artifact not found' });

  validateFileArtifact(artifact);

  let minVersion = 1;
  if (!sameArtifactOwner(artifact, binding)) {
    const [ownerPermix, hydrated] = await Promise.all([
      fetchOwnerPermix(binding),
      hydrate('artifact', artifact),
    ]);
    const floor = artifactMinimumReadableVersion(ownerPermix, hydrated);
    if (floor === null) {
      // If a backing grant expired before the cron ran, reconcile lazily so the binding either
      // shifts to its preserved copy (owned by binding.owner) or drops cleanly.
      await reconcileExpiredArtifactBindings({ artifactIds: [artifact.id] });
      const refreshed = await db.resourceBinding.findUnique({ where: { id: binding.id } });
      if (!refreshed?.sourceArtifactId || refreshed.sourceArtifactId === artifact.id) {
        throw makeError({ status: 404, message: 'No active file version available' });
      }
      const shiftedArtifact = await db.artifact.findUnique({
        where: { id: refreshed.sourceArtifactId },
      });
      if (!shiftedArtifact) throw makeError({ status: 404, message: 'Artifact not found' });
      validateFileArtifact(shiftedArtifact);
      artifact = shiftedArtifact;
      minVersion = 1;
    } else {
      minVersion = floor;
    }
  }

  const type = resourceBindingType(binding.targetModel, binding.bindingType);
  const latest = await db.fileVersion.findFirst({
    where: {
      artifactId: artifact.id,
      status: FileVersionStatus.active,
      ...(minVersion > 1 ? { version: { gte: minVersion } } : {}),
      ...(type?.artifact.contentTypePrefix
        ? { contentType: { startsWith: type.artifact.contentTypePrefix, mode: 'insensitive' } }
        : {}),
    },
    orderBy: { version: 'desc' },
  });
  if (!latest) throw makeError({ status: 404, message: 'No active file version available' });

  return presignFileVersionDownload(artifact, latest, input.disposition);
};
