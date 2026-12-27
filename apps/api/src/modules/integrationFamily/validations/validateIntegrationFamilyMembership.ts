/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import {
  applyWriteDataOverPreviousRow,
  partyKeyColumns,
  polymorphicAxis,
  polymorphicKeyColumns,
} from '@template/db';
import type { Integration, IntegrationFamily } from '@template/db/generated/client/client';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { extractRelationId, type RelationConnectInput } from '#/hooks/shared/extractRelationId';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';

export type IntegrationFamilyMemberRow = Partial<Integration> & {
  integrationFamily?: RelationConnectInput;
};

const familySelect: Record<string, true> = {
  id: true,
  key: true,
  ownerModel: true,
  ...recordFromKeys(
    partyKeyColumns(polymorphicAxis('IntegrationFamily', 'ownerModel')),
    () => true as const,
  ),
};

const notAmongOwnersFamilies = (integrationFamilyId: string) =>
  makeError({
    status: 422,
    message: `Integration family ${integrationFamilyId} is not one of this owner's integration families`,
  });

const validateMember = (row: IntegrationFamilyMemberRow, family: IntegrationFamily) => {
  const sameOwner =
    row.ownerModel === family.ownerModel &&
    polymorphicKeyColumns('IntegrationFamily', 'ownerModel', family.ownerModel).every(
      (column) => row[column as keyof Integration] === family[column as keyof IntegrationFamily],
    );
  if (!sameOwner) throw notAmongOwnersFamilies(family.id);
  if (row.provider && findProvider(row.provider)?.integrationFamily !== family.key)
    throw makeError({
      status: 422,
      message: `A ${row.provider} integration joins only the integration family the catalog names for it`,
    });
};

export const validateIntegrationFamilyMembership = async (
  rows: readonly IntegrationFamilyMemberRow[],
): Promise<void> => {
  const members = rows.flatMap((written) => {
    const row: IntegrationFamilyMemberRow = applyWriteDataOverPreviousRow(undefined, written, {
      model: 'Integration',
    });
    const integrationFamilyId = extractRelationId(
      'Integration',
      row.integrationFamilyId,
      written.integrationFamily,
      'integrationFamilyId',
    );
    return integrationFamilyId ? [{ row, integrationFamilyId }] : [];
  });
  if (!members.length) return;

  const familiesById = await fetchRowsById<IntegrationFamily>(
    'IntegrationFamily',
    uniqMap(members, ({ integrationFamilyId }) => integrationFamilyId),
    familySelect,
  );

  for (const { row, integrationFamilyId } of members) {
    const family = familiesById[integrationFamilyId];
    if (!family) throw notAmongOwnersFamilies(integrationFamilyId);
    validateMember(row, family);
  }
};
