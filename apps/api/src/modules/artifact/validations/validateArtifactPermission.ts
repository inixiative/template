/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import type { Artifact } from '@template/db/generated/client/client';
import type { Permix } from '@template/permissions/client';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';

type ArtifactAction = 'own' | 'delete' | 'manage' | 'operate' | 'read';

export const validateArtifactPermission = (
  permix: Permix,
  artifact: Artifact,
  action: ArtifactAction,
): Promise<void> => validateRecordPermission(permix, 'artifact', artifact, action);
