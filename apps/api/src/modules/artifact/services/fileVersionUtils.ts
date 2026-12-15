/**
 * @atlas
 * @kind utils
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, type HydratedRecord, hydrate } from '@template/db';
import type { Artifact, FileVersion } from '@template/db/generated/client/client';
import { artifactMinimumReadableVersion } from '@template/permissions';
import type { Permix } from '@template/permissions/client';
import { omit } from 'lodash-es';
import { makeError } from '#/lib/errors';

export type PublicFileVersion = Omit<FileVersion, 'key'>;

export const omitFileVersionKey = (fileVersion: FileVersion): PublicFileVersion =>
  omit(fileVersion, 'key');

export const fetchArtifactMinimumReadableVersionOrThrow = async (
  permix: Permix,
  artifact: Artifact,
  hydratedArtifact?: HydratedRecord,
): Promise<number> => {
  const hydrated = hydratedArtifact ?? (await hydrate('artifact', artifact));
  const minimumVersion = artifactMinimumReadableVersion(permix, hydrated);
  if (minimumVersion === null) throw makeError({ status: 403, message: 'Forbidden' });
  return minimumVersion;
};

export const fetchReadableFileVersionOrThrow = async (
  permix: Permix,
  artifact: Artifact,
  version: number,
  hydratedArtifact?: HydratedRecord,
): Promise<FileVersion> => {
  const minimumVersion = await fetchArtifactMinimumReadableVersionOrThrow(
    permix,
    artifact,
    hydratedArtifact,
  );
  const row = await db.fileVersion.findUnique({
    where: { artifactId_version: { artifactId: artifact.id, version } },
  });
  if (!row) throw makeError({ status: 404, message: 'File version not found' });
  if (row.version < minimumVersion) throw makeError({ status: 403, message: 'Forbidden' });
  return row;
};

export const allocateNextFileVersionNumber = async (artifactId: string): Promise<number> =>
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
    return fn(locked);
  });
