/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import type { Integration, IntegrationFamily } from '@template/db/generated/client/client';
import { isEqual, pick, uniq } from 'lodash-es';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';

const OWNER_COLUMNS = ['ownerModel', 'userId', 'organizationId', 'spaceId'] as const;

type OwnerRow = Pick<IntegrationFamily, 'id' | (typeof OWNER_COLUMNS)[number]>;

export type IntegrationFamilyMemberRow = Partial<Pick<Integration, 'integrationFamilyId'>> &
  Partial<Pick<Integration, (typeof OWNER_COLUMNS)[number]>>;

const ownerOf = (row: Partial<Record<(typeof OWNER_COLUMNS)[number], unknown>>) => ({
  userId: null,
  organizationId: null,
  spaceId: null,
  ...pick(row, OWNER_COLUMNS),
});

export const validateIntegrationFamilyOwner = async (
  rows: readonly IntegrationFamilyMemberRow[],
): Promise<void> => {
  const members = rows.filter((row) => row.integrationFamilyId);
  if (!members.length) return;

  const familiesById = await fetchRowsById<OwnerRow>(
    'IntegrationFamily',
    uniq(members.map((row) => row.integrationFamilyId as string)),
    { id: true, ownerModel: true, userId: true, organizationId: true, spaceId: true },
  );

  for (const member of members) {
    const family = familiesById[member.integrationFamilyId as string];
    if (!family)
      throw makeError({
        status: 422,
        message: `Integration family ${member.integrationFamilyId} not found`,
      });
    if (!isEqual(ownerOf(family), ownerOf(member)))
      throw makeError({
        status: 422,
        message: 'An integration and its integration family must have the same owner',
      });
  }
};
