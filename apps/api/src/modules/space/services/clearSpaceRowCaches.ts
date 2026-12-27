/**
 * @atlas
 * @kind service
 * @partOf feature:tenancy, primitive:caching
 * @uses infrastructure:prisma
 */
import { db, type Prisma, wherePolymorphicPartyIsOneOf } from '@template/db';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { cacheKeysByModel } from '#/hooks/cache/constants/cacheKeysByModel';
import { queueCacheClear } from '#/hooks/cache/queueCacheClear';
import { spaceKeyColumns } from '#/modules/space/services/spaceKeyColumns';

// why: the space's organization reaches these rows by ON UPDATE CASCADE, which the cache hook never sees.
export const clearSpaceRowCaches = async (spaceId: string, organizationId: string) => {
  for (const model of Object.keys(cacheKeysByModel) as Prisma.ModelName[]) {
    for (const { spaceField, organizationField } of spaceKeyColumns(model)) {
      const rows = (await db.withDeleted(() =>
        db.delegate(model).findMany({ where: { [spaceField]: spaceId } }),
      )) as Record<string, unknown>[];
      await queueCacheClear(model, [
        ...rows,
        ...rows.map((row) => ({ ...row, [organizationField]: organizationId })),
      ]);
    }
  }
  const sharedArtifacts = await db.artifactEffectivePermission.findMany({
    where: {
      artifactPermission: {
        OR: [
          { granteeSpaceId: spaceId },
          {
            granteeCustomerRelationship: wherePolymorphicPartyIsOneOf(
              'CustomerRelationship',
              ['customerModel', 'providerModel'],
              [{ model: 'Space', id: spaceId }],
            ),
          },
        ],
      },
    },
    select: { artifactId: true },
  });
  if (sharedArtifacts.length > 0) {
    await queueCacheClear(
      'Artifact',
      uniqMap(sharedArtifacts, (row) => row.artifactId).map((id) => ({ id })),
    );
  }
};
