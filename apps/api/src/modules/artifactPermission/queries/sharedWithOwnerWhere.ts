/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import {
  BIND_NAME_BY_OWNER_MODEL,
  isBindableOwnerModel,
  type Prisma,
  polymorphicKeyColumnOrThrow,
} from '@template/db';
import type { ValidatedContext } from '#/lib/context/validatedRequestData';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { defaultOrderBy } from '#/modules/artifact/queries/ownerArtifactsQuery';
import {
  contextArtifactOwner,
  type OwnerRef,
  ownerColumns,
} from '#/modules/artifact/services/artifactOwner';

const sharedWithOwnerWhere = (
  directGrantee: Prisma.ArtifactPermissionWhereInput,
  owner: OwnerRef,
): Prisma.ArtifactPermissionWhereInput => {
  const now = new Date();
  const columns = ownerColumns(owner);
  const granteeBranches: Prisma.ArtifactPermissionWhereInput[] = [directGrantee];
  if (isBindableOwnerModel(owner.ownerModel)) {
    granteeBranches.push({
      granteeModel: 'CustomerRelationship',
      granteeCustomerRelationship: {
        customerModel: owner.ownerModel,
        [polymorphicKeyColumnOrThrow('CustomerRelationship', 'customerModel', owner.ownerModel)]:
          columns[BIND_NAME_BY_OWNER_MODEL[owner.ownerModel]]!,
      },
    });
  }

  return {
    AND: [{ OR: granteeBranches }, { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
  };
};

export const ownerArtifactPermissionsQuery = (
  c: ValidatedContext<'query', { orderBy?: string[] }>,
) => {
  const owner = contextArtifactOwner(c);
  return {
    where: sharedWithOwnerWhere(submodelOwnerWhere(c), owner),
    include: { artifact: true },
    orderBy: defaultOrderBy(c, { createdAt: 'desc' as const }),
  };
};
