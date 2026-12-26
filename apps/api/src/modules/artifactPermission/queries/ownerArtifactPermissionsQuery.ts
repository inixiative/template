/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { isBindableOwnerModel, type Prisma, wherePolymorphicSideIsOneOf } from '@template/db';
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
      granteeCustomerRelationship: wherePolymorphicSideIsOneOf(
        'CustomerRelationship',
        ['customerModel', 'providerModel'],
        owners,
      ),
      artifact: {
        NOT: wherePolymorphicSideIsOneOf('Artifact', 'ownerModel', owners),
      },
    },
  ];
};

export const ownerArtifactPermissionsQuery = (c: Context<AppEnv>) => {
  const owner = contextResource<'user' | 'organization' | 'space'>(c);
  const sharedDirectly = submodelOwnerWhere(c);
  return {
    where: {
      AND: [
        {
          OR: [
            sharedDirectly,
            ...sharedThroughCustomerRelationship(sharedDirectly.granteeModel, owner.id),
          ],
        },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      ],
    } satisfies Prisma.ArtifactPermissionWhereInput,
    include: { artifact: true },
    defaultOrderBy: { createdAt: 'desc' as const },
  };
};
