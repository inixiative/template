/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { type EmailFieldLabels, fieldLabel } from '@template/ui/lib/email/fieldLabel';

export const fieldChipLabel = (
  expr: string,
  fallback: string | null,
  labels?: EmailFieldLabels,
): string =>
  fallback === null ? fieldLabel(expr, labels) : `${fieldLabel(expr, labels)} (or “${fallback}”)`;
