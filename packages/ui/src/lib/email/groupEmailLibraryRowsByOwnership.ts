/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';
import { partition } from 'lodash-es';

export type EmailLibraryOwnershipGroups = {
  own: EmailTemplateListRow[];
  inherited: EmailTemplateListRow[];
};

export const groupEmailLibraryRowsByOwnership = (
  rows: readonly EmailTemplateListRow[],
): EmailLibraryOwnershipGroups => {
  const [own, inherited] = partition(rows, (row) => row.ownership === 'own');
  return { own, inherited };
};
