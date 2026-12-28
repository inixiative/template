/**
 * @atlas
 * @kind service
 * @partOf primitive:authz, feature:files
 * @uses infrastructure:prisma
 */
import type { HydratedRecord } from '@template/db';
import type { Role } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { check } from '@template/permissions/rebac/check';
import { roleHierarchy, roleToStandardAction } from '@template/permissions/roles/shared';
import { uniq } from 'es-toolkit';

export const artifactEffectiveRole = (permix: Permix, hydrated: HydratedRecord): Role | null => {
  // why: public/tenant access is reported on effectiveReadAccess/effectiveOperateAccess, not synthesized as a role.
  const withoutAccess = {
    ...hydrated,
    effectiveReadAccess: 'private',
    effectiveOperateAccess: 'private',
  };
  for (const role of [...roleHierarchy].reverse()) {
    if (check(permix, 'artifact', withoutAccess, roleToStandardAction(role))) return role;
  }
  return null;
};

type HydratedEffectivePermission = {
  artifactPermission?: { fromVersion?: number | null } | null;
};

export const artifactMinimumReadableVersion = (
  permix: Permix,
  hydrated: HydratedRecord,
  bridgeData?: Record<string, Record<string, unknown>[]>,
): number | null => {
  const grants = (
    Array.isArray(hydrated.artifactEffectivePermissions)
      ? hydrated.artifactEffectivePermissions
      : []
  ) as HydratedEffectivePermission[];
  if (
    check(permix, 'artifact', { ...hydrated, artifactEffectivePermissions: [] }, 'read', bridgeData)
  ) {
    return 1;
  }
  const candidateVersions = uniq(
    grants
      .map((grant) => grant.artifactPermission?.fromVersion)
      .filter((version): version is number => typeof version === 'number' && version >= 1),
  ).sort((a, b) => a - b);
  for (const candidateVersion of candidateVersions) {
    const allowed = grants.filter(
      (grant) =>
        typeof grant.artifactPermission?.fromVersion === 'number' &&
        grant.artifactPermission.fromVersion <= candidateVersion,
    );
    if (
      check(
        permix,
        'artifact',
        { ...hydrated, artifactEffectivePermissions: allowed },
        'read',
        bridgeData,
      )
    ) {
      return candidateVersion;
    }
  }
  return null;
};
