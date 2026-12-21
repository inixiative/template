/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailOwnerModel } from '@template/db/generated/client/client';
import type { EmailOwnerRef } from '@template/email/render/owner';

type EmailLibraryRow<T extends { ownerModel: EmailOwnerModel }> = T & {
  ownership: 'own' | 'inherited';
};

export const emailLibraryRowsWithOwnership = <T extends { ownerModel: EmailOwnerModel }>(
  rows: T[],
  owner: EmailOwnerRef,
): EmailLibraryRow<T>[] =>
  rows.map((row) => ({
    ...row,
    ownership: row.ownerModel === owner.ownerModel ? 'own' : 'inherited',
  }));
