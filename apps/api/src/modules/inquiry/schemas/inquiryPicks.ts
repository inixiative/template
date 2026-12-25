/**
 * @atlas
 * @kind schema
 * @partOf feature:inquiry
 * @uses infrastructure:prisma
 */
import type { ModelNarrowing } from '@inixiative/json-rules';
import { pickedByName } from '@template/db/lens';

export const inquiryPicks: string[] = ['type', 'status', 'sourceModel', 'targetModel', 'expiresAt'];

export const inquiryPartyRelations: Record<string, ModelNarrowing> = {
  sourceUser: pickedByName,
  sourceOrganization: pickedByName,
  sourceSpace: pickedByName,
  targetUser: pickedByName,
  targetOrganization: pickedByName,
  targetSpace: pickedByName,
};
