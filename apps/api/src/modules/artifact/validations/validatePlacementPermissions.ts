/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import type { Artifact } from '@template/db/generated/client/client';
import { ArtifactKind } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { isRootKind } from '@template/shared/artifact';
import { makeError } from '#/lib/errors';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { artifactPseudoRecord, sameArtifactOwner } from '#/modules/artifact/services/artifactOwner';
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
    await validateRecordPermission(
      permix,
      'artifact',
      artifactPseudoRecord(ArtifactKind.root, container),
      'create',
    );
  }
  const containerAction = mode === 'manage' || isCustomAccess ? 'manage' : 'operate';
  await validateRecordPermission(permix, 'artifact', container, containerAction);
  const sameOwner = sameArtifactOwner(artifact, container);
  if (!sameOwner && mode === 'delete') return;
  await validateRecordPermission(permix, 'artifact', artifact, sameOwner ? 'manage' : 'read');
  if (sameOwner && mode !== 'delete' && placementWidensEffectiveAccess(container, mode, access)) {
    const minimumReadableVersion = await fetchArtifactMinimumReadableVersionOrThrow(
      permix,
      artifact,
    );
    if (minimumReadableVersion > 1) throw makeError({ status: 403, message: 'Forbidden' });
  }
};
