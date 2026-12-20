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
  polymorphicKeyColumns,
} from '@template/db';
import { keyBy, mapValues } from 'lodash-es';
import type { ValidatedContext } from '#/lib/context/validatedRequestData';
import { defaultOrderBy } from '#/modules/artifact/queries/ownerArtifactsQuery';
import {
  contextArtifactOwner,
  type OwnerRef,
  ownerColumns,
} from '#/modules/artifact/services/artifactOwner';

const GRANTEE_KEY_TO_OWNER_FIELD = {
  granteeUserId: 'userId',
  granteeOrganizationId: 'organizationId',
  granteeSpaceId: 'spaceId',
} as const;

const sharedWithOwnerWhere = (owner: OwnerRef): Prisma.ArtifactPermissionWhereInput => {
  const now = new Date();
  const columns = ownerColumns(owner);
  const directGrantee = {
    granteeModel: owner.ownerModel,
    ...mapValues(
      keyBy(polymorphicKeyColumns('ArtifactPermission', 'granteeModel', owner.ownerModel)),
      (key) => columns[GRANTEE_KEY_TO_OWNER_FIELD[key as keyof typeof GRANTEE_KEY_TO_OWNER_FIELD]]!,
    ),
  } as Prisma.ArtifactPermissionWhereInput;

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
    where: sharedWithOwnerWhere(owner),
    include: { artifact: true },
    orderBy: defaultOrderBy(c, { createdAt: 'desc' as const }),
  };
};
