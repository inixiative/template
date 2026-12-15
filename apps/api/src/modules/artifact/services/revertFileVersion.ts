/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { makeError } from '#/lib/errors';
import {
  allocateNextFileVersionNumber,
  fetchReadableFileVersionOrThrow,
  omitFileVersionKey,
  type PublicFileVersion,
  withLockedFileArtifact,
} from '#/modules/artifact/services/fileVersionUtils';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';

export const revertFileVersion = async (
  permix: Permix,
  artifact: Artifact,
  input: { version: number },
): Promise<PublicFileVersion> => {
  validateFileArtifact(artifact);
  const created = await withLockedFileArtifact(artifact.id, async (locked) => {
    const target = await fetchReadableFileVersionOrThrow(permix, locked, input.version);
    if (target.status !== FileVersionStatus.active) {
      throw makeError({ status: 422, message: 'Only active file versions can be reverted to' });
    }
    const version = await allocateNextFileVersionNumber(locked.id);
    return db.fileVersion.create({
      data: {
        artifactId: locked.id,
        version,
        key: target.key,
        contentType: target.contentType,
        size: target.size,
        sha256: target.sha256,
        status: FileVersionStatus.active,
        revertedFrom: target.version,
      },
    });
  });

  return omitFileVersionKey(created);
};
