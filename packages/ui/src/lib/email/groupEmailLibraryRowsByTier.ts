/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailLibraryRow } from '@template/ui/lib/email/emailLibraryRow';
import { partition } from 'lodash-es';

export type EmailLibraryTierGroups = {
  own: EmailLibraryRow[];
  inherited: EmailLibraryRow[];
};

export const groupEmailLibraryRowsByTier = (
  rows: readonly EmailLibraryRow[],
): EmailLibraryTierGroups => {
  const [own, inherited] = partition(rows, (row) => row.tier === 'own');
  return { own, inherited };
};
