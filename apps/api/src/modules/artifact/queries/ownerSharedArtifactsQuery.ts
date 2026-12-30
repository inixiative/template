/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { isBindableOwnerModel, type Prisma, wherePolymorphicPartyIsOneOf } from '@template/db';
import type { Context } from 'hono';
import { contextResource } from '#/lib/context/contextResource';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import type { AppEnv } from '#/types/appEnv';

const sharedThroughCustomerRelationship = (
  ownerModel: string,
  ownerId: string,
): Prisma.ArtifactPermissionWhereInput[] => {
  if (!isBindableOwnerModel(ownerModel)) return [];
  const owners = [{ model: ownerModel, id: ownerId }];
  return [
    {
      granteeModel: 'CustomerRelationship',
      granteeCustomerRelationship: wherePolymorphicPartyIsOneOf(
        'CustomerRelationship',
        ['customerModel', 'providerModel'],
        owners,
      ),
      artifact: {
        NOT: wherePolymorphicPartyIsOneOf('Artifact', 'ownerModel', owners),
      },
    },
  ];
};

export const ownerSharedArtifactsQuery = (c: Context<AppEnv>) => {
  const owner = contextResource<'user' | 'organization' | 'space'>(c);
  const directGrantee = submodelOwnerWhere(c, 'artifactPermission');
  const activeGrantWhere: Prisma.ArtifactPermissionWhereInput = {
    AND: [
      {
        OR: [
          directGrantee,
          ...sharedThroughCustomerRelationship(directGrantee.granteeModel, owner.id),
        ],
      },
      { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    ],
  };

  return {
    where: { artifactPermissions: { some: activeGrantWhere } } satisfies Prisma.ArtifactWhereInput,
    include: {
      artifactPermissions: { where: activeGrantWhere, orderBy: { createdAt: 'asc' as const } },
    } satisfies Prisma.ArtifactInclude,
    defaultOrderBy: { name: 'asc' as const },
  };
};
