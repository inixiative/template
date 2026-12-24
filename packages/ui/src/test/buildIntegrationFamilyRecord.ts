/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories, primitive:sdk
 */
import { buildIntegrationFamily } from '@template/db/test';
import type { MeReadManyIntegrationFamiliesResponse } from '@template/sdk';
import { noOwnerIds, type RecordOwner } from '@template/ui/test/recordOwner';

type IntegrationFamilyRecord = MeReadManyIntegrationFamiliesResponse['data'][number];

export const buildIntegrationFamilyRecord = async (
  input: RecordOwner &
    Pick<IntegrationFamilyRecord, 'key'> &
    Partial<Pick<IntegrationFamilyRecord, 'name'>>,
): Promise<IntegrationFamilyRecord> => {
  const { entity } = await buildIntegrationFamily({ ...noOwnerIds, ...input });
  return entity.__serialize();
};
