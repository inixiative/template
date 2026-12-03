/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';

const DEFAULT_EMAIL_LOCALE = 'en';

const matchesSearch = (row: EmailTemplateListRow, needle: string): boolean =>
  row.name.toLowerCase().includes(needle) ||
  row.slug.toLowerCase().includes(needle) ||
  (row.locale !== DEFAULT_EMAIL_LOCALE && row.locale.toLowerCase() === needle);

export const filterEmailLibraryRows = (
  rows: readonly EmailTemplateListRow[],
  search: string,
): EmailTemplateListRow[] => {
  const needle = search.trim().toLowerCase();
  if (!needle) return [...rows];
  return rows.filter((row) => matchesSearch(row, needle));
};
