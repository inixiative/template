/**
 * @atlas
 * @kind service
 * @partOf feature:integrations
 * @uses infrastructure:prisma
 */
import { db, polymorphicKeyColumns } from '@template/db';
import type { Integration, IntegrationFamily } from '@template/db/generated/client/client';
import type { IntegrationFamilyKey } from '@template/db/generated/client/enums';
import { pick } from 'lodash-es';
import { fetchOnePerOwnerRowForUpdate } from '#/modules/integration/services/fetchOnePerOwnerRowForUpdate';

type IntegrationOwner = Pick<Integration, 'ownerModel'> &
  Partial<Pick<Integration, 'userId' | 'organizationId' | 'spaceId'>>;

export const findOrCreateIntegrationFamily = async (
  owner: IntegrationOwner,
  key: IntegrationFamilyKey,
): Promise<IntegrationFamily> => {
  const row = {
    key,
    ...pick(owner, [
      'ownerModel',
      ...polymorphicKeyColumns('IntegrationFamily', 'ownerModel', owner.ownerModel),
    ]),
  } as Pick<IntegrationFamily, 'key' | 'ownerModel'>;

  const existing = await fetchOnePerOwnerRowForUpdate<IntegrationFamily>('IntegrationFamily', row);
  if (!existing) return db.integrationFamily.create({ data: row });
  if (!existing.deletedAt) return existing;
  return db.withDeleted(() =>
    db.integrationFamily.update({ where: { id: existing.id }, data: { deletedAt: null } }),
  );
};
