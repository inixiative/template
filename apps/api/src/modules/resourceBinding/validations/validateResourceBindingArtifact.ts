/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db } from '@template/db';
import type { Permix } from '@template/permissions/client';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import {
  fetchResourceBindingOwnerPermixOrThrow,
  type OwnerRef,
} from '#/lib/permissions/ownerPermissions';
import { validateArtifactPermission } from '#/modules/artifact/validations/validateArtifactPermission';

export const validateResourceBindingArtifact = async (
  permix: Permix,
  owner: OwnerRef,
  sourceArtifactId: string,
): Promise<void> => {
  const artifact = await db.artifact.findUnique({ where: { id: sourceArtifactId } });
  if (!artifact) {
    throw makeError({ status: 404, message: 'Artifact not found' });
  }

  await validateArtifactPermission(permix, artifact, 'read');

  const bindingOwnerPermix = await fetchResourceBindingOwnerPermixOrThrow(owner);
  if (!(await holdsOnRecord(bindingOwnerPermix, 'artifact', artifact, 'read'))) {
    throw makeError({
      status: 422,
      message: `${owner.ownerModel} does not have read access to this artifact`,
    });
  }
};
