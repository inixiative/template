/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import {
  applyWriteDataOverPreviousRow,
  polymorphicAxis,
  polymorphicKeyColumns,
  sideKeyColumns,
} from '@template/db';
import type { Integration, IntegrationFamily } from '@template/db/generated/client/client';
import { uniq } from 'lodash-es';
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
  ...Object.fromEntries(
    sideKeyColumns(polymorphicAxis('IntegrationFamily', 'ownerModel')).map((column) => [
      column,
      true,
    ]),
  ),
};

const validateMember = (row: IntegrationFamilyMemberRow, family: IntegrationFamily) => {
  const sameOwner =
    row.ownerModel === family.ownerModel &&
    polymorphicKeyColumns('IntegrationFamily', 'ownerModel', family.ownerModel).every(
      (column) => row[column as keyof Integration] === family[column as keyof IntegrationFamily],
    );
  if (!sameOwner)
    throw makeError({
      status: 422,
      message: 'An integration and its integration family must have the same owner',
    });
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
    uniq(members.map(({ integrationFamilyId }) => integrationFamilyId)),
    familySelect,
  );

  for (const { row, integrationFamilyId } of members) {
    const family = familiesById[integrationFamilyId];
    if (!family)
      throw makeError({
        status: 422,
        message: `Integration family ${integrationFamilyId} not found`,
      });
    validateMember(row, family);
  }
};
