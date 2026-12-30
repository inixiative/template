/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { type HydratedRecord, hydrate, pseudoRecord } from '@template/db';
import type { Artifact, ArtifactPermission } from '@template/db/generated/client/client';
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
  grant: Pick<ArtifactPermission, 'role' | 'granteeModel'> & Partial<ArtifactPermission>,
): Promise<void> => {
  const hydrated = await hydrate('artifact', artifact);
  const permission = {
    ...(await hydrate(
      'artifactPermission',
      pseudoRecord('ArtifactPermission', { ...grant, artifactId: artifact.id }),
    )),
    artifact: hydrated,
  };
  if (!check(permix, 'artifactPermission', permission, 'create'))
    throw makeError({ status: 403, message: 'Forbidden' });
  validateArtifactPermissionFromVersion(permix, hydrated, grant.fromVersion ?? 1);
};
