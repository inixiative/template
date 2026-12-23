/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses primitive:authz
 */
import type { ArtifactKind } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { type OwnerRef, ownerColumns } from '#/modules/artifact/services/artifactOwner';

export const validateArtifactCreateAtOwner = (
  permix: Permix,
  kind: ArtifactKind,
  owner: OwnerRef,
): Promise<void> =>
  validateRecordPermission(
    permix,
    'artifact',
    {
      id: '',
      kind,
      effectiveReadAccess: 'private',
      effectiveOperateAccess: 'private',
      ...ownerColumns(owner),
    },
    'create',
  );
