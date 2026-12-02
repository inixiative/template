/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailLibraryRow } from '@template/ui/lib/email/emailLibraryRow';

const DEFAULT_EMAIL_LOCALE = 'en';

const matchesSearch = (row: EmailLibraryRow, needle: string): boolean =>
  row.label.toLowerCase().includes(needle) ||
  row.slug.toLowerCase().includes(needle) ||
  (row.locale !== DEFAULT_EMAIL_LOCALE && row.locale.toLowerCase() === needle);

export const filterEmailLibraryRows = (
  rows: readonly EmailLibraryRow[],
  search: string,
): EmailLibraryRow[] => {
  const needle = search.trim().toLowerCase();
  if (!needle) return [...rows];
  return rows.filter((row) => matchesSearch(row, needle));
};
