/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { type HydratedRecord, hydrate } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import type { Role } from '@template/db/generated/client/enums';
import { artifactMinimumReadableVersion } from '@template/permissions';
import type { Permix } from '@template/permissions/client';
import { check } from '@template/permissions/rebac';
import { makeError } from '#/lib/errors';

export const validateArtifactPermissionFromVersion = (
  permix: Permix,
  hydratedArtifact: HydratedRecord,
  fromVersion: number,
): void => {
  const minimumReadableVersion = artifactMinimumReadableVersion(permix, hydratedArtifact);
  if (minimumReadableVersion === null || fromVersion < minimumReadableVersion) {
    throw makeError({ status: 403, message: 'Forbidden' });
  }
};

export const validateArtifactPermissionGrant = async (
  permix: Permix,
  artifact: Artifact,
  role: Role,
  fromVersion = 1,
): Promise<void> => {
  const hydrated = await hydrate('artifact', artifact);
  const allowed = check(
    permix,
    'artifactPermission',
    { id: '', artifactId: artifact.id, role, artifact: hydrated },
    'create',
  );
  if (!allowed) throw makeError({ status: 403, message: 'Forbidden' });
  validateArtifactPermissionFromVersion(permix, hydrated, fromVersion);
};
