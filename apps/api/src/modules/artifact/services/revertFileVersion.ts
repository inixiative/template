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
  fetchNextFileVersionNumber,
  fetchReadableFileVersionByIdOrThrow,
  omitFileVersionKey,
  type PublicFileVersion,
  withLockedFileArtifact,
} from '#/modules/artifact/services/fileVersionUtils';

export const revertFileVersion = async (
  permix: Permix,
  fileVersion: FileVersion,
  input: { description?: string | null },
): Promise<PublicFileVersion> => {
  const created = await withLockedFileArtifact(fileVersion.artifactId, async (locked) => {
    const target = await fetchReadableFileVersionByIdOrThrow(permix, locked, fileVersion.id);
    if (target.status !== FileVersionStatus.active) {
      throw makeError({ status: 422, message: 'Only active file versions can be reverted to' });
    }
    const version = await fetchNextFileVersionNumber(locked.id);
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
        description: input.description || null,
      },
    });
  });

  return omitFileVersionKey(created);
};
