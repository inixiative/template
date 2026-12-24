/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories, primitive:sdk
 */
import { buildIntegrationFamily } from '@template/db/test';
import type { OwnerIntegrationFamily } from '@template/ui/lib/ownerIntegrationFamiliesQueryOptions';
import { noOwnerIds, type RecordOwner } from '@template/ui/test/recordOwner';

export const buildIntegrationFamilyRecord = async (
  input: RecordOwner &
    Pick<OwnerIntegrationFamily, 'key'> &
    Partial<Pick<OwnerIntegrationFamily, 'name'>>,
): Promise<OwnerIntegrationFamily> => {
  const { entity } = await buildIntegrationFamily({ ...noOwnerIds, ...input });
  return entity.__serialize();
};
