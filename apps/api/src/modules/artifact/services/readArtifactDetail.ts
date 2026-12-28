/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, type HydratedRecord, hydrate, hydrateMany } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { artifactEffectiveRole, artifactMinimumReadableVersion } from '@template/permissions';
import type { Permix } from '@template/permissions/client';
import { check } from '@template/permissions/rebac';
import { omit } from 'es-toolkit';
import type { Context } from 'hono';
import { includeArtifactDetail } from '#/modules/artifact/queries/artifactIncludes';
import { sameArtifactOwner } from '#/modules/artifact/services/artifactOwner';
import type { AppEnv } from '#/types/appEnv';

const callerPlacementPermissions = (
  permix: Permix,
  hydratedPlacement: HydratedRecord,
  targetRel: 'artifact' | 'containerArtifact',
): { canRead: boolean; canManage: boolean } => {
  if (!check(permix, 'artifactPlacement', hydratedPlacement, 'read')) {
    return { canRead: false, canManage: false };
  }
  const hydratedTarget = hydratedPlacement[targetRel] as HydratedRecord | undefined;
  return {
    canRead: true,
    canManage: hydratedTarget ? check(permix, 'artifact', hydratedTarget, 'manage') : false,
  };
};

export const readArtifactDetail = async (c: Context<AppEnv>, artifact: Artifact) => {
  const permix = c.get('permix');
  const [loaded, hydrated] = await Promise.all([
    db.artifact.findUniqueOrThrow({ where: { id: artifact.id }, include: includeArtifactDetail }),
    hydrate('artifact', artifact),
  ]);
  const {
    artifactPlacementsAsArtifact: rawPlacements,
    artifactPlacementsAsContainer: rawContents,
    artifactPermissions: rawPermissions,
    artifactEffectivePermissions: rawEffectivePermissions,
    resourceBindings: rawBindings,
    fileVersions: rawFileVersions,
    ...scalarArtifact
  } = loaded;

  const canManage = check(permix, 'artifact', hydrated, 'manage');
  const parentRole = artifactEffectiveRole(permix, hydrated);
  const minimumReadableVersion = artifactMinimumReadableVersion(permix, hydrated);
  const fileVersions =
    minimumReadableVersion !== null
      ? rawFileVersions.filter((fileVersion) => fileVersion.version >= minimumReadableVersion)
      : [];

  const placementRows = [
    ...rawPlacements.map(({ containerArtifact: _container, ...placement }) => placement),
    ...rawContents.map(({ artifact: _child, ...placement }) => placement),
  ];

  const bindingRows = rawBindings.map((binding) =>
    omit(binding, ['sourceArtifact', 'targetUser', 'targetOrganization', 'targetSpace']),
  );

  const [hydratedPlacements, hydratedBindings] = await Promise.all([
    hydrateMany('artifactPlacement', placementRows),
    hydrateMany('resourceBinding', bindingRows),
  ]);
  const visibleBindings = rawBindings.filter((_, index) =>
    check(permix, 'resourceBinding', hydratedBindings[index]!, 'read'),
  );

  const artifactPlacementsAsArtifact = rawPlacements
    .flatMap(({ containerArtifact, ...placement }, index) => {
      const permissions = callerPlacementPermissions(
        permix,
        hydratedPlacements[index]!,
        'containerArtifact',
      );
      if (!permissions.canRead) return [];
      const { artifactPermissions, ...containerScalar } = containerArtifact;
      return [
        {
          ...placement,
          containerArtifact: {
            ...containerScalar,
            artifactPermissions: permissions.canManage ? artifactPermissions : [],
          },
        },
      ];
    })
    .sort((a, b) => a.containerArtifact.name.localeCompare(b.containerArtifact.name));

  const contentOffset = rawPlacements.length;
  const artifactPlacementsAsContainer = rawContents
    .flatMap(({ artifact: child, ...placement }, index) => {
      const permissions = callerPlacementPermissions(
        permix,
        hydratedPlacements[contentOffset + index]!,
        'artifact',
      );
      if (!permissions.canRead) return [];
      const {
        artifactPlacementsAsArtifact: childPlacements,
        artifactPermissions: childPermissions,
        ...childScalar
      } = child;
      const sameOwnerPlacementCount = childPlacements.filter((p) =>
        sameArtifactOwner(p.containerArtifact, child),
      ).length;
      return [
        {
          ...placement,
          artifact: {
            ...childScalar,
            artifactPermissions: permissions.canManage ? childPermissions : [],
            exclusive:
              permissions.canManage &&
              sameArtifactOwner(child, artifact) &&
              sameOwnerPlacementCount === 1,
          },
        },
      ];
    })
    .sort((a, b) => a.artifact.name.localeCompare(b.artifact.name));

  const now = new Date();
  return {
    ...scalarArtifact,
    effectiveRole: parentRole,
    artifactPlacementsAsArtifact,
    artifactPlacementsAsContainer,
    artifactPermissions: canManage ? rawPermissions : [],
    artifactEffectivePermissions: canManage
      ? rawEffectivePermissions.filter(
          ({ artifactPermission }) =>
            !artifactPermission.expiresAt || artifactPermission.expiresAt > now,
        )
      : [],
    resourceBindings: visibleBindings,
    fileVersions,
  };
};
