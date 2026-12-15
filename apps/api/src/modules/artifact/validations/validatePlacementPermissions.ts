/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import type { Artifact, ArtifactPlacement } from '@template/db/generated/client/client';
import { ArtifactKind } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { isRootKind } from '@template/shared/artifact';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import { sameArtifactOwner } from '#/modules/artifact/services/artifactOwner';
import { validateArtifactCreateAtOwner } from '#/modules/artifact/validations/validateArtifactCreateAtOwner';
import { validateArtifactPermission } from '#/modules/artifact/validations/validateArtifactPermission';
import {
  isCustomPlacementAccess,
  type PlacementAccessInput,
  resolvePlacementAccess,
} from '#/modules/artifact/validations/validatePlacementAccess';
import { fetchArtifactMinimumReadableVersionOrThrow } from '#/modules/fileVersion/services/fileVersionUtils';

const placementWidensEffectiveAccess = (
  container: Artifact,
  mode: 'create' | 'manage',
  access?: PlacementAccessInput,
): boolean => {
  const effective = mode === 'create' ? resolvePlacementAccess(container, access) : access;
  if (!effective) return false;
  return (
    effective.readAccess === 'public' ||
    effective.readAccess === 'tenant' ||
    effective.operateAccess === 'tenant' ||
    (effective.readAccess === 'inherit' && container.effectiveReadAccess !== 'private') ||
    (effective.operateAccess === 'inherit' && container.effectiveOperateAccess !== 'private')
  );
};

export const validatePlacementPermissions = async (
  permix: Permix,
  artifact: Artifact,
  container: Artifact,
  mode: 'create' | 'delete' | 'manage',
  access?: PlacementAccessInput,
): Promise<void> => {
  const isCustomAccess = mode === 'create' && isCustomPlacementAccess(container, access);
  if (mode === 'create' && isRootKind(container.kind)) {
    await validateArtifactCreateAtOwner(permix, ArtifactKind.root, container);
  }
  const containerAction = mode === 'manage' || isCustomAccess ? 'manage' : 'operate';
  await validateArtifactPermission(permix, container, containerAction);
  const sameOwner = sameArtifactOwner(artifact, container);
  if (!sameOwner && mode === 'delete') return;
  await validateArtifactPermission(permix, artifact, sameOwner ? 'manage' : 'read');
  if (sameOwner && mode !== 'delete' && placementWidensEffectiveAccess(container, mode, access)) {
    const minimumReadableVersion = await fetchArtifactMinimumReadableVersionOrThrow(
      permix,
      artifact,
    );
    if (minimumReadableVersion > 1) throw makeError({ status: 403, message: 'Forbidden' });
  }
};

export const validatePlacementDeletable = async (
  permix: Permix,
  placement: ArtifactPlacement,
): Promise<void> => {
  if (!(await holdsOnRecord(permix, 'artifactPlacement', placement, 'delete'))) {
    throw makeError({ status: 403, message: 'Forbidden' });
  }
};
