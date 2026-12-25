/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories, primitive:sdk
 */
import { buildIntegration } from '@template/db/test';
import type { IntegrationSummaryRecord } from '@template/ui/lib/projectContextQueries';
import { noOwnerIds, type RecordOwner } from '@template/ui/test/recordOwner';

export const buildIntegrationSummaryRecord = async (
  input: RecordOwner &
    Pick<IntegrationSummaryRecord, 'name'> &
    Partial<Pick<IntegrationSummaryRecord, 'provider' | 'integrationFamilyId'>>,
): Promise<IntegrationSummaryRecord> => {
  const { entity } = await buildIntegration({
    ...noOwnerIds,
    provider: null,
    full: false,
    ...input,
    integrationFamilyId: input.integrationFamilyId ?? null,
  });
  return { ...entity.__serialize(), targetEntitlements: [] };
};
