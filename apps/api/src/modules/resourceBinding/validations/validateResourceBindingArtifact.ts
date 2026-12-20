/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, type HydratedRecord, hydrate } from '@template/db';
import type { Permix } from '@template/permissions/client';
import { check } from '@template/permissions/rebac';
import { makeError } from '#/lib/errors';
import {
  type BindingOwner,
  fetchBindingOwnerPermixOrThrow,
} from '#/lib/permissions/ownerPermissions';

export const validateResourceBindingArtifact = async (
  permix: Permix,
  owner: BindingOwner,
  sourceArtifactId: string,
): Promise<void> => {
  const artifact = await db.artifact.findUnique({ where: { id: sourceArtifactId } });
  if (!artifact) {
    throw makeError({ status: 404, message: 'Artifact not found' });
  }

  const [hydrated, bindingOwnerPermix] = await Promise.all([
    hydrate('artifact', artifact as HydratedRecord),
    fetchBindingOwnerPermixOrThrow(owner),
  ]);

  if (!check(permix, 'artifact', hydrated, 'read')) {
    throw makeError({ status: 403, message: 'Forbidden' });
  }
  if (!check(bindingOwnerPermix, 'artifact', hydrated, 'read')) {
    throw makeError({
      status: 422,
      message: `${owner.ownerModel} does not have read access to this artifact`,
    });
  }
};
