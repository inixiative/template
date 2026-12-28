/**
 * @atlas
 * @kind utils
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, hydrate, makeLock } from '@template/db';
import type { Artifact, FileVersion } from '@template/db/generated/client/client';
import { artifactMinimumReadableVersion } from '@template/permissions';
import type { Permix } from '@template/permissions/client';
import { omit } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import { validateArtifactPermissionFromVersion } from '#/modules/artifact/validations/validateArtifactPermissionGrant';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';

export type PublicFileVersion = Omit<FileVersion, 'key'>;

export const omitFileVersionKey = (fileVersion: FileVersion): PublicFileVersion =>
  omit(fileVersion, ['key']);

export const fetchArtifactMinimumReadableVersion = async (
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

export const fetchReadableFileVersionById = async (
  permix: Permix,
  artifact: Artifact,
  fileVersionId: string,
): Promise<FileVersion> => {
  const minimumReadableVersion = await fetchArtifactMinimumReadableVersion(permix, artifact);
  const row = await db.fileVersion.findUnique({ where: { id: fileVersionId } });
  if (!row || row.artifactId !== artifact.id) {
    throw makeError({ status: 404, message: 'File version not found' });
  }
  if (row.version < minimumReadableVersion) throw makeError({ status: 403, message: 'Forbidden' });
  return row;
};

export const FILE_VERSION_CONFIRM_LOCK = { ttlMs: 30_000, heartbeatMs: 10_000 } as const;
export const FILE_VERSION_CONFIRM_LOCK_WAIT_MS = 15_000;

class FileVersionConfirmLockBusyError extends Error {
  constructor() {
    super('File version confirm lock is busy');
  }
}

export const withFileVersionConfirmLock = async <T>(
  fileVersionId: string,
  fn: () => Promise<T>,
  waitMs: number = FILE_VERSION_CONFIRM_LOCK_WAIT_MS,
): Promise<T> => {
  const lockOptions = {
    ...FILE_VERSION_CONFIRM_LOCK,
    service: 'fileVersion:confirm',
    identifier: fileVersionId,
  };
  const acquireOptions = {
    waitMs,
    onTimeout: () =>
      makeError({
        status: 409,
        message: 'Another confirmation for this file version is still in progress; please retry',
      }),
  };

  if (db.isInTxn()) return db.withLockUntilSettled(lockOptions, fn, acquireOptions);

  const lock = makeLock(lockOptions);
  await lock.acquire(acquireOptions);
  try {
    return await fn();
  } finally {
    await lock.release();
  }
};

/**
 * Non-blocking acquire for background sweepers: returns `null` when a live `confirmFileVersion`
 * holds the lock, while letting any error thrown inside `fn` propagate cleanly.
 */
export const tryWithFileVersionConfirmLock = async <T>(
  fileVersionId: string,
  fn: () => Promise<T>,
): Promise<{ acquired: true; value: T } | { acquired: false }> => {
  const lockOptions = {
    ...FILE_VERSION_CONFIRM_LOCK,
    service: 'fileVersion:confirm',
    identifier: fileVersionId,
  };
  const acquireOptions = {
    waitMs: 0,
    onTimeout: () => new FileVersionConfirmLockBusyError(),
  };

  const lock = makeLock(lockOptions);
  try {
    await lock.acquire(acquireOptions);
  } catch (error) {
    if (error instanceof FileVersionConfirmLockBusyError) return { acquired: false };
    throw error;
  }
  try {
    return { acquired: true, value: await fn() };
  } finally {
    await lock.release();
  }
};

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
