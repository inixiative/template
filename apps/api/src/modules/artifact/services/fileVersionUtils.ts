/**
 * @atlas
 * @kind utils
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, hydrate } from '@template/db';
import type { Artifact, FileVersion } from '@template/db/generated/client/client';
import { artifactMinimumReadableVersion } from '@template/permissions';
import type { Permix } from '@template/permissions/client';
import { omit } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { validateArtifactPermissionFromVersion } from '#/modules/artifact/validations/validateArtifactPermissionGrant';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';

export type PublicFileVersion = Omit<FileVersion, 'key'>;

export const omitFileVersionKey = (fileVersion: FileVersion): PublicFileVersion =>
  omit(fileVersion, 'key');

export const fetchArtifactMinimumReadableVersionOrThrow = async (
  permix: Permix,
  artifact: Artifact,
): Promise<number> => {
  const hydrated = await hydrate('artifact', artifact);
  const minimumReadableVersion = artifactMinimumReadableVersion(permix, hydrated);
  if (minimumReadableVersion === null) throw makeError({ status: 403, message: 'Forbidden' });
  return minimumReadableVersion;
};

export const validateFileVersionReadable = async (
  permix: Permix,
  artifact: Artifact,
  version: number,
): Promise<void> => {
  const hydrated = await hydrate('artifact', artifact);
  validateArtifactPermissionFromVersion(permix, hydrated, version);
};

export const fetchReadableFileVersionByIdOrThrow = async (
  permix: Permix,
  artifact: Artifact,
  fileVersionId: string,
): Promise<FileVersion> => {
  const minimumReadableVersion = await fetchArtifactMinimumReadableVersionOrThrow(permix, artifact);
  const row = await db.fileVersion.findUnique({ where: { id: fileVersionId } });
  if (!row || row.artifactId !== artifact.id) {
    throw makeError({ status: 404, message: 'File version not found' });
  }
  if (row.version < minimumReadableVersion) throw makeError({ status: 403, message: 'Forbidden' });
  return row;
};

export const fetchNextFileVersionNumber = async (artifactId: string): Promise<number> =>
  db.withDeleted(async () => {
    const result = await db.fileVersion.aggregate({
      where: { artifactId },
      _max: { version: true },
    });
    return (result._max.version ?? 0) + 1;
  });

export const withLockedFileArtifact = <T>(
  artifactId: string,
  fn: (locked: Artifact) => Promise<T>,
): Promise<T> =>
  db.txn(async () => {
    const [locked] = await db.findForUpdate<Artifact>('Artifact', { id: artifactId });
    if (!locked) throw makeError({ status: 404, message: 'Artifact not found' });
    validateFileArtifact(locked);
    return fn(locked);
  });
