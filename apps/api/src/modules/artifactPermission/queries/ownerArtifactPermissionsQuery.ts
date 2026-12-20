/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { isBindableOwnerModel, type Prisma, wherePolymorphicSideIsOneOf } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import type { ValidatedContext } from '#/lib/context/validatedRequestData';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { defaultOrderBy } from '#/modules/artifact/queries/ownerArtifactsQuery';

const sharedThroughCustomerRelationship = (
  ownerModel: string,
  ownerId: string,
): Prisma.ArtifactPermissionWhereInput[] => {
  if (!isBindableOwnerModel(ownerModel)) return [];
  return [
    {
      granteeModel: 'CustomerRelationship',
      granteeCustomerRelationship: wherePolymorphicSideIsOneOf(
        'CustomerRelationship',
        ['customerModel', 'providerModel'],
        [{ model: ownerModel, id: ownerId }],
      ),
      artifact: {
        NOT: wherePolymorphicSideIsOneOf('Artifact', 'ownerModel', [
          { model: ownerModel, id: ownerId },
        ]),
      },
    },
  ];
};

export const ownerArtifactPermissionsQuery = (
  c: ValidatedContext<'query', { orderBy?: string[] }>,
) => {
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
    orderBy: defaultOrderBy(c, { createdAt: 'desc' as const }),
  };
};
