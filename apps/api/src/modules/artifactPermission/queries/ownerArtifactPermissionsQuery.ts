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

type ListContext = ValidatedContext<'query', { orderBy?: string[] }>;

const granteeBranches = (c: ListContext): Prisma.ArtifactPermissionWhereInput[] => {
  const directGranteeWhere = submodelOwnerWhere(c);
  const customerModel = directGranteeWhere.granteeModel;
  if (!isBindableOwnerModel(customerModel)) return [directGranteeWhere];
  return [
    directGranteeWhere,
    {
      granteeModel: 'CustomerRelationship',
      granteeCustomerRelationship: wherePolymorphicSideIsOneOf(
        'CustomerRelationship',
        'customerModel',
        [{ model: customerModel, id: contextResource<'user' | 'organization' | 'space'>(c).id }],
      ),
    },
  ];
};

export const ownerArtifactPermissionsQuery = (c: ListContext) => ({
  where: {
    AND: [
      { OR: granteeBranches(c) },
      { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    ],
  } satisfies Prisma.ArtifactPermissionWhereInput,
  include: { artifact: true },
  orderBy: defaultOrderBy(c, { createdAt: 'desc' as const }),
});
