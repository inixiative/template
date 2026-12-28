/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db } from '@template/db';
import type { FileVersion } from '@template/db/generated/client/client';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { makeError } from '#/lib/errors';
import {
  fetchReadableFileVersionById,
  omitFileVersionKey,
  type PublicFileVersion,
  withLockedFileArtifact,
} from '#/modules/fileVersion/services/fileVersionUtils';
import { reconcileExpiredArtifactBindings } from '#/modules/resourceBinding/services/reconcileExpiredArtifactBindings';

export const revertFileVersion = async (
  permix: Permix,
  fileVersion: FileVersion,
  input: { description?: string | null },
): Promise<PublicFileVersion> => {
  // why: reconcile expired bindings before taking Postgres row locks so Redis locks strictly precede DB locks.
  await reconcileExpiredArtifactBindings({ artifactIds: [fileVersion.artifactId] });
  const created = await withLockedFileArtifact(fileVersion.artifactId, async (locked) => {
    const target = await fetchReadableFileVersionById(permix, locked, fileVersion.id);
    if (target.status !== FileVersionStatus.active) {
      throw makeError({ status: 422, message: 'Only active file versions can be reverted to' });
    }
    return db.fileVersion.create({
      data: {
        artifactId: locked.id,
        key: target.key,
        contentType: target.contentType,
        size: target.size,
        sha256: target.sha256,
        status: FileVersionStatus.active,
        confirmedAt: new Date(),
        revertedFrom: target.version,
        description: input.description || null,
      },
    });
  });

  return omitFileVersionKey(created);
};
