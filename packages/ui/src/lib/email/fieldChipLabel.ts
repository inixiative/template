/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { fieldLabel } from '@template/ui/lib/email/fieldLabel';

export const fieldChipLabel = (expr: string, fallback: string | null): string =>
  fallback === null ? fieldLabel(expr) : `${fieldLabel(expr)} (or “${fallback}”)`;
